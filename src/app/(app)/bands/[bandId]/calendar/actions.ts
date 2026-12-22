"use server";

import { getTranslations } from "next-intl/server";
import { prisma } from "@/lib/prisma";
import { requireMembership } from "@/lib/access";
import { canEditOwned, type PermissionContext } from "@/lib/band-permissions";
import { getEventSchema } from "@/lib/validation";
import { getEnabledFeatures } from "@/lib/features";
import { notifyBand } from "@/lib/notifications";
import { createEventRow, formatEventDate, loadLineupTemplate, notifyNewEvent } from "@/lib/event-creation";
import { shiftWeeks, weeklyOccurrences } from "@/lib/event-series";
import { deadlineForOccurrence, parseDeadline } from "@/lib/reminder-rules";
import { sendManualReminder } from "@/lib/event-reminders";
import { uploadBandFileAction } from "../files/actions";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { randomUUID } from "crypto";
import type { EventType, GigStatus } from "@/generated/prisma/client";

export type FormState = { error?: string } | undefined;

type LocationResolution = { location: string | null; locationId: string | null; label: string | null };

/**
 * EIN Ortsfeld im Terminformular: Freitext, Verknüpfung zu einem bestehenden Ort
 * oder Neuanlage eines Orts - je nach "locationMode" im Formular (fehlt dieses Feld,
 * z. B. weil das Orte-Feature für die Band deaktiviert ist, gilt Freitext als Fallback).
 */
async function resolveEventLocation(
  bandId: string,
  locationsEnabled: boolean,
  formData: FormData,
  textLocation: string | undefined,
  canCreateLocation: boolean
): Promise<LocationResolution | { error: string }> {
  const mode = locationsEnabled ? formData.get("locationMode") : null;

  if (mode === "existing") {
    const locationId = String(formData.get("locationId") || "");
    const location = await prisma.location.findUnique({ where: { id: locationId, bandId } });
    if (!location) {
      const t = await getTranslations("validation");
      return { error: t("invalidLocation") };
    }
    return { location: null, locationId: location.id, label: location.name };
  }

  if (mode === "new") {
    if (!canCreateLocation) {
      const t = await getTranslations("calendar.actions");
      return { error: t("noPermissionToCreateLocation") };
    }
    const name = String(formData.get("newLocationName") || "").trim();
    if (!name) {
      const t = await getTranslations("validation");
      return { error: t("nameRequired") };
    }
    const address = String(formData.get("newLocationAddress") || "").trim() || null;
    const created = await prisma.location.create({ data: { bandId, name, address } });
    return { location: null, locationId: created.id, label: created.name };
  }

  return { location: textLocation || null, locationId: null, label: textLocation || null };
}

async function parseEventForm(formData: FormData) {
  const t = await getTranslations("validation");
  return getEventSchema(t).safeParse({
    title: formData.get("title"),
    type: formData.get("type"),
    startsAt: formData.get("startsAt"),
    endsAt: formData.get("endsAt"),
    location: formData.get("location") || undefined,
    description: formData.get("description") || undefined,
    repeatWeekly: formData.get("repeatWeekly") === "on",
    repeatUntil: formData.get("repeatUntil") || undefined,
    arrivalAt: formData.get("arrivalAt") || undefined,
    soundcheckAt: formData.get("soundcheckAt") || undefined,
    technicalRequirements: formData.get("technicalRequirements") || undefined,
    gigStatus: formData.get("gigStatus") || undefined,
    responseDeadline: formData.get("responseDeadline") || undefined,
  });
}

export async function createEventAction(
  bandId: string,
  _prevState: FormState,
  formData: FormData
): Promise<FormState> {
  const { user, membership, can } = await requireMembership(bandId);
  const t = await getTranslations("calendar.actions");
  if (!can("events", "CONTRIBUTE")) {
    return { error: t("guestsCannotCreate") };
  }

  const parsed = await parseEventForm(formData);
  if (!parsed.success) {
    const tValidation = await getTranslations("validation");
    return { error: parsed.error.issues[0]?.message ?? tValidation("invalidInput") };
  }
  const data = parsed.data;
  const participantIds = formData.getAll("participantIds").map(String);

  const locationResult = await resolveEventLocation(
    bandId,
    getEnabledFeatures(membership.band).locations,
    formData,
    data.location,
    can("locations", "EDIT")
  );
  if ("error" in locationResult) {
    return { error: locationResult.error };
  }

  const start = new Date(data.startsAt);
  const end = new Date(data.endsAt);

  const seriesId = data.repeatWeekly ? randomUUID() : null;
  const occurrences = weeklyOccurrences(start, end, data.repeatWeekly ? data.repeatUntil : undefined);

  // Vorlage fuer die Besetzung: nur einmal vorab gelesen, damit alle Termine
  // einer wiederkehrenden Serie denselben Ausgangsstand erhalten.
  const lineupTemplate = await loadLineupTemplate(bandId, data.type);

  const firstEvent = await prisma.$transaction(async (tx) => {
    let first: { id: string } | null = null;
    for (const [weekIndex, occ] of occurrences.entries()) {
      const created = await createEventRow(
        tx,
        {
          bandId,
          createdById: user.id,
          title: data.title,
          type: data.type as EventType,
          startsAt: occ.startsAt,
          endsAt: occ.endsAt,
          location: locationResult.location,
          locationId: locationResult.locationId,
          description: data.description || null,
          seriesId,
          arrivalAt: data.arrivalAt ? shiftWeeks(new Date(data.arrivalAt), weekIndex) : null,
          soundcheckAt: data.soundcheckAt ? shiftWeeks(new Date(data.soundcheckAt), weekIndex) : null,
          technicalRequirements: data.technicalRequirements || null,
          gigStatus: (data.gigStatus as GigStatus | undefined) ?? null,
          responseDeadline: deadlineForOccurrence(parseDeadline(data.responseDeadline), weekIndex),
          participantIds,
        },
        lineupTemplate
      );
      if (!first) first = created;
    }
    return first!;
  });

  await notifyNewEvent({
    bandId,
    eventId: firstEvent.id,
    actorId: user.id,
    actorName: user.name ?? "",
    title: data.title,
    startsAt: start,
    locationLabel: locationResult.label,
    occurrenceCount: occurrences.length,
  });

  revalidatePath(`/bands/${bandId}/calendar`);
  redirect(`/bands/${bandId}/calendar/${firstEvent.id}`);
}

async function canEditEvent(bandId: string, eventId: string, userId: string, perms: PermissionContext) {
  const event = await prisma.event.findUnique({
    where: { id: eventId, bandId },
    select: { createdById: true },
  });
  if (!event) return false;
  return canEditOwned(perms, "events", event.createdById, userId);
}

export async function updateEventAction(
  bandId: string,
  eventId: string,
  _prevState: FormState,
  formData: FormData
): Promise<FormState> {
  const { user, membership, perms, can } = await requireMembership(bandId);
  const t = await getTranslations("calendar.actions");
  if (!(await canEditEvent(bandId, eventId, user.id, perms))) {
    return { error: t("noPermissionToEdit") };
  }

  const parsed = await parseEventForm(formData);
  if (!parsed.success) {
    const tValidation = await getTranslations("validation");
    return { error: parsed.error.issues[0]?.message ?? tValidation("invalidInput") };
  }
  const data = parsed.data;
  const participantIds = formData.getAll("participantIds").map(String);

  const locationResult = await resolveEventLocation(
    bandId,
    getEnabledFeatures(membership.band).locations,
    formData,
    data.location,
    can("locations", "EDIT")
  );
  if ("error" in locationResult) {
    return { error: locationResult.error };
  }

  // Beim (erneuten) Umstellen auf GIG die Besetzung aus dem globalen Katalog
  // vorbefuellen, aber nur, solange der Termin noch keine eigene Besetzung hat -
  // verhindert Doppel-Seeding beim mehrfachen Hin- und Herschalten der Terminart.
  const lineupTemplate =
    data.type === "GIG" && (await prisma.eventLineupEntry.count({ where: { eventId } })) === 0
      ? await prisma.bandLineupRole.findMany({ where: { bandId }, orderBy: { order: "asc" } })
      : [];

  // Die Gig-Felder werden nur bei type "GIG" ueberhaupt im Formular angezeigt.
  // Beim Wechsel zu einer anderen Terminart bleiben bereits gesetzte Werte in
  // der DB unangetastet (nur ausgeblendet, nicht geloescht) - analog zur
  // Besetzung (siehe lineupTemplate oben).
  const gigFieldUpdates =
    data.type === "GIG"
      ? {
          arrivalAt: data.arrivalAt ? new Date(data.arrivalAt) : null,
          soundcheckAt: data.soundcheckAt ? new Date(data.soundcheckAt) : null,
          technicalRequirements: data.technicalRequirements || null,
          gigStatus: (data.gigStatus as GigStatus | undefined) ?? "INQUIRY",
        }
      : {};

  const responseDeadline = parseDeadline(data.responseDeadline);
  const previous = await prisma.event.findUniqueOrThrow({
    where: { id: eventId },
    select: { responseDeadline: true },
  });
  const deadlineChanged = previous.responseDeadline?.getTime() !== responseDeadline?.getTime();

  await prisma.$transaction([
    prisma.event.update({
      where: { id: eventId, bandId },
      data: {
        title: data.title,
        type: data.type as EventType,
        startsAt: new Date(data.startsAt),
        endsAt: new Date(data.endsAt),
        location: locationResult.location,
        locationId: locationResult.locationId,
        description: data.description || null,
        responseDeadline,
        ...gigFieldUpdates,
      },
    }),
    // Neue Frist = neue Erinnerungen.
    ...(deadlineChanged ? [prisma.eventReminder.deleteMany({ where: { eventId } })] : []),
    prisma.eventParticipant.deleteMany({ where: { eventId } }),
    prisma.eventParticipant.createMany({
      data: participantIds.map((userId) => ({ eventId, userId })),
    }),
    ...(lineupTemplate.length > 0
      ? [
          prisma.eventLineupEntry.createMany({
            data: lineupTemplate.map((role) => ({
              eventId,
              role: role.name,
              order: role.order,
              assignedToId: role.defaultAssigneeId,
            })),
          }),
        ]
      : []),
  ]);

  await notifyBand({
    bandId,
    event: "EVENT_CHANGE",
    excludeUserId: user.id,
    namespace: "calendar.actions",
    buildMessage: (t, format) => ({
      subject: t("notifyEventChangedSubject", { title: data.title }),
      body: t("notifyEventChangedBody", {
        name: user.name ?? "",
        title: data.title,
        date: formatEventDate(format, new Date(data.startsAt)),
        locationSuffix: locationResult.label ? t("locationSuffix", { location: locationResult.label }) : "",
      }),
    }),
    path: `/bands/${bandId}/calendar/${eventId}`,
  });

  revalidatePath(`/bands/${bandId}/calendar`);
  redirect(`/bands/${bandId}/calendar/${eventId}`);
}

export async function deleteEventAction(bandId: string, eventId: string) {
  const { user, perms } = await requireMembership(bandId);
  if (!(await canEditEvent(bandId, eventId, user.id, perms))) return;

  // Vor dem Loeschen lesen, damit die Benachrichtigung noch Titel/Datum kennt.
  const event = await prisma.event.findUnique({
    where: { id: eventId, bandId },
    select: { title: true, startsAt: true },
  });

  await prisma.event.delete({ where: { id: eventId, bandId } });

  if (event) {
    await notifyBand({
      bandId,
      event: "EVENT_CHANGE",
      excludeUserId: user.id,
      namespace: "calendar.actions",
      buildMessage: (t, format) => ({
        subject: t("notifyEventCancelledSubject", { title: event.title }),
        body: t("notifyEventCancelledBody", {
          name: user.name ?? "",
          title: event.title,
          date: formatEventDate(format, event.startsAt),
        }),
      }),
      path: `/bands/${bandId}/calendar`,
    });
  }

  revalidatePath(`/bands/${bandId}/calendar`);
  redirect(`/bands/${bandId}/calendar`);
}

export async function respondAvailabilityAction(
  bandId: string,
  eventId: string,
  status: "YES" | "NO" | "MAYBE"
) {
  const { user } = await requireMembership(bandId);

  await prisma.availability.upsert({
    where: { eventId_userId: { eventId, userId: user.id } },
    create: { eventId, userId: user.id, status },
    update: { status, respondedAt: new Date() },
  });

  revalidatePath(`/bands/${bandId}/calendar/${eventId}`);
}

export type ReminderState = { error?: string; success?: string } | undefined;

/** "Jetzt erinnern": wer den Termin bearbeiten darf, erinnert alle ohne Rueckmeldung. */
export async function sendReminderAction(bandId: string, eventId: string): Promise<ReminderState> {
  const { user, membership, perms } = await requireMembership(bandId);
  const t = await getTranslations("calendar.reminders");
  if (!getEnabledFeatures(membership.band).communication || !(await canEditEvent(bandId, eventId, user.id, perms))) {
    return { error: t("notPossible") };
  }
  const result = await sendManualReminder(bandId, eventId, { id: user.id, name: user.name ?? "" });
  revalidatePath(`/bands/${bandId}/calendar/${eventId}`);
  return "error" in result ? { error: t(result.error) } : { success: t("sent", { count: result.sent }) };
}

export async function uploadEventFileAction(
  bandId: string,
  eventId: string,
  prevState: FormState,
  formData: FormData
): Promise<FormState> {
  formData.set("eventId", eventId);
  const result = await uploadBandFileAction(bandId, prevState, formData);
  revalidatePath(`/bands/${bandId}/calendar/${eventId}`);
  return result;
}

/**
 * Ersetzt die komplette Besetzung eines Gigs durch die im Formular uebermittelte
 * Liste (gleiches "alles ersetzen"-Muster wie bei updateLineupRolesAction fuer
 * den globalen Katalog) - einfacher und robuster als Einzel-Diffing bei einer
 * kurzen, gelegentlich bearbeiteten Liste.
 */
export async function saveLineupAction(
  bandId: string,
  eventId: string,
  _prevState: FormState,
  formData: FormData
): Promise<FormState> {
  const { can } = await requireMembership(bandId);
  if (!can("lineup", "EDIT")) return undefined;

  const event = await prisma.event.findUnique({ where: { id: eventId, bandId }, select: { id: true } });
  if (!event) return undefined;

  const roles = formData.getAll("role").map(String);
  const assignedToIds = formData.getAll("assignedToId").map(String);
  const assignedToNames = formData.getAll("assignedToName").map(String);

  const entries = roles
    .map((role, i) => ({
      role: role.trim(),
      assignedToId: assignedToIds[i] || null,
      assignedToName: assignedToNames[i]?.trim() || null,
    }))
    .filter((entry) => entry.role.length > 0);

  await prisma.$transaction([
    prisma.eventLineupEntry.deleteMany({ where: { eventId } }),
    prisma.eventLineupEntry.createMany({
      data: entries.map((entry, order) => ({
        eventId,
        order,
        role: entry.role,
        assignedToId: entry.assignedToId,
        assignedToName: entry.assignedToId ? null : entry.assignedToName,
      })),
    }),
  ]);

  revalidatePath(`/bands/${bandId}/calendar/${eventId}`);
  return undefined;
}

/**
 * Proben-Tracking (Modul rehearsalTrackingEnabled): explizite Zuordnung
 * "dieser Song wurde an diesem Probentermin geuebt". Nur fuer Termine vom Typ
 * REHEARSAL, nur bei aktivem Modul.
 */
async function assertRehearsalTrackingEvent(bandId: string, eventId: string) {
  const { membership, can } = await requireMembership(bandId);
  if (!can("events", "CONTRIBUTE")) return null;
  if (!getEnabledFeatures(membership.band).rehearsalTracking) return null;
  const event = await prisma.event.findUnique({
    where: { id: eventId, bandId },
    select: { id: true, type: true },
  });
  if (!event || event.type !== "REHEARSAL") return null;
  return { userId: membership.userId };
}

export async function addRehearsalSongAction(bandId: string, eventId: string, songId: string) {
  const ctx = await assertRehearsalTrackingEvent(bandId, eventId);
  if (!ctx) return;
  const song = await prisma.song.findUnique({ where: { id: songId, bandId }, select: { id: true } });
  if (!song) return;
  await prisma.rehearsalSong.upsert({
    where: { eventId_songId: { eventId, songId } },
    create: { eventId, songId, addedById: ctx.userId },
    update: {},
  });
  revalidatePath(`/bands/${bandId}/calendar/${eventId}`);
  revalidatePath(`/bands/${bandId}/songs/${songId}`);
}

export async function removeRehearsalSongAction(bandId: string, eventId: string, songId: string) {
  const ctx = await assertRehearsalTrackingEvent(bandId, eventId);
  if (!ctx) return;
  await prisma.rehearsalSong.deleteMany({ where: { eventId, songId } });
  revalidatePath(`/bands/${bandId}/calendar/${eventId}`);
  revalidatePath(`/bands/${bandId}/songs/${songId}`);
}

export async function saveRehearsalSongNoteAction(
  bandId: string,
  eventId: string,
  songId: string,
  formData: FormData
) {
  const ctx = await assertRehearsalTrackingEvent(bandId, eventId);
  if (!ctx) return;
  const note = ((formData.get("note") as string) ?? "").trim() || null;
  await prisma.rehearsalSong.upsert({
    where: { eventId_songId: { eventId, songId } },
    create: { eventId, songId, addedById: ctx.userId, note },
    update: { note },
  });
  revalidatePath(`/bands/${bandId}/calendar/${eventId}`);
}
