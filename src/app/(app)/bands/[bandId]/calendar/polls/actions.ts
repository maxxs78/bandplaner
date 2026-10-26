"use server";

import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireMembership, canManageContent, isGuestAccessExpired } from "@/lib/access";
import { canManagePoll } from "@/lib/date-poll-access";
import { getEnabledFeatures } from "@/lib/features";
import { notifyBand } from "@/lib/notifications";
import { createEventRow, loadLineupTemplate, notifyNewEvent } from "@/lib/event-creation";
import { MAX_POLL_OPTIONS } from "@/lib/date-polls";
import type { EventType } from "@/generated/prisma/client";

export type FormState = { error?: string } | undefined;

const EVENT_TYPES: EventType[] = ["REHEARSAL", "GIG", "MEETING", "OTHER"];
const ANSWERS = ["YES", "MAYBE", "NO"] as const;

const pollsPath = (bandId: string) => `/bands/${bandId}/calendar/polls`;
const pollPath = (bandId: string, pollId: string) => `/bands/${bandId}/calendar/polls/${pollId}`;

export async function createDatePollAction(
  bandId: string,
  _prevState: FormState,
  formData: FormData
): Promise<FormState> {
  const { user, membership } = await requireMembership(bandId);
  const t = await getTranslations("datePolls.actions");
  const features = getEnabledFeatures(membership.band);
  if (!features.datePolls) return { error: t("disabled") };
  if (!canManageContent(membership.role)) return { error: t("guestsCannotCreate") };

  const title = String(formData.get("title") ?? "").trim();
  if (title.length < 2) return { error: t("titleRequired") };

  const typeRaw = String(formData.get("type") ?? "");
  const type = EVENT_TYPES.find((v) => v === typeRaw) ?? "REHEARSAL";

  let location = String(formData.get("location") ?? "").trim() || null;
  const description = String(formData.get("description") ?? "").trim() || null;

  let locationId: string | null = null;
  let locationLabel = location;
  const locationIdRaw = String(formData.get("locationId") ?? "");
  if (locationIdRaw && features.locations) {
    const place = await prisma.location.findUnique({ where: { id: locationIdRaw, bandId } });
    if (!place) return { error: t("invalidLocation") };
    locationId = place.id;
    locationLabel = place.name;
    location = null;
  }

  // Beginn/Ende kommen wie im Terminformular als datetime-local-Strings und werden
  // genauso (new Date(...)) interpretiert, damit ein spaeter festgelegter Termin
  // exakt zur angezeigten Option passt.
  const starts = formData.getAll("optionStart").map(String);
  const ends = formData.getAll("optionEnd").map(String);
  const now = new Date();
  const options: { startsAt: Date; endsAt: Date }[] = [];
  for (let i = 0; i < Math.max(starts.length, ends.length); i++) {
    const s = (starts[i] ?? "").trim();
    const e = (ends[i] ?? "").trim();
    if (!s && !e) continue;
    if (!s || !e) return { error: t("invalidOption") };
    const startsAt = new Date(s);
    const endsAt = new Date(e);
    if (Number.isNaN(startsAt.getTime()) || Number.isNaN(endsAt.getTime())) {
      return { error: t("invalidOption") };
    }
    if (endsAt <= startsAt) return { error: t("endAfterStart") };
    if (startsAt < now) return { error: t("optionInPast") };
    options.push({ startsAt, endsAt });
  }
  if (options.length < 2) return { error: t("minOptions") };
  if (options.length > MAX_POLL_OPTIONS) return { error: t("maxOptions", { max: MAX_POLL_OPTIONS }) };
  const seen = new Set(options.map((o) => `${o.startsAt.getTime()}-${o.endsAt.getTime()}`));
  if (seen.size !== options.length) return { error: t("duplicateOption") };
  options.sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());

  const poll = await prisma.datePoll.create({
    data: {
      bandId,
      title,
      type,
      location,
      locationId,
      description,
      createdById: user.id,
      options: { create: options.map((o, order) => ({ ...o, order })) },
    },
  });

  await notifyBand({
    bandId,
    event: "NEW_POLL",
    excludeUserId: user.id,
    namespace: "datePolls.actions",
    buildMessage: (tm) => ({
      subject: tm("notifyNewPollSubject", { title }),
      body: tm("notifyNewPollBody", {
        name: user.name ?? "",
        title,
        count: options.length,
        locationSuffix: locationLabel ? tm("locationSuffix", { location: locationLabel }) : "",
      }),
    }),
    path: pollPath(bandId, poll.id),
  });

  revalidatePath(pollsPath(bandId));
  revalidatePath(`/bands/${bandId}/calendar`);
  redirect(pollPath(bandId, poll.id));
}

/** Antwort einer Person auf eine einzelne Terminoption - aenderbar, solange die Umfrage offen ist. */
export async function voteDatePollAction(
  bandId: string,
  pollId: string,
  optionId: string,
  status: "YES" | "MAYBE" | "NO"
) {
  const { user, membership } = await requireMembership(bandId);
  if (!getEnabledFeatures(membership.band).datePolls) return;
  if (!ANSWERS.includes(status)) return;

  const option = await prisma.datePollOption.findFirst({
    where: { id: optionId, pollId, poll: { bandId, status: "OPEN" } },
    select: { id: true },
  });
  if (!option) return;

  await prisma.datePollVote.upsert({
    where: { optionId_userId: { optionId, userId: user.id } },
    create: { optionId, userId: user.id, status },
    update: { status },
  });

  revalidatePath(pollPath(bandId, pollId));
  revalidatePath(pollsPath(bandId));
}

/**
 * Legt aus einer Option den Termin an (ueber dieselbe Logik wie das Terminformular),
 * uebernimmt die Antworten als Verfuegbarkeit und schliesst die Umfrage ab.
 */
export async function finalizeDatePollAction(bandId: string, pollId: string, optionId: string) {
  const { user, membership, isFinanceAdmin } = await requireMembership(bandId);
  if (!getEnabledFeatures(membership.band).datePolls) return;

  const poll = await prisma.datePoll.findUnique({
    where: { id: pollId, bandId },
    include: {
      place: { select: { name: true } },
      options: { include: { votes: { select: { userId: true, status: true } } } },
    },
  });
  if (!poll || !canManagePoll(membership.role, isFinanceAdmin, user.id, poll)) return;
  const option = poll.options.find((o) => o.id === optionId);
  if (!option || poll.status !== "OPEN") return;

  const members = await prisma.membership.findMany({
    where: { bandId },
    select: { userId: true, role: true, guestUntil: true },
  });
  const participantIds = members.filter((m) => !isGuestAccessExpired(m)).map((m) => m.userId);
  const participantSet = new Set(participantIds);
  const lineupTemplate = await loadLineupTemplate(bandId, poll.type);

  let eventId: string;
  try {
    eventId = await prisma.$transaction(async (tx) => {
      // Zuerst "beanspruchen": schliesst Doppelklicks/parallele Aufrufe aus, bevor ein Termin entsteht.
      const claimed = await tx.datePoll.updateMany({
        where: { id: pollId, bandId, status: "OPEN" },
        data: { status: "CLOSED", closedAt: new Date() },
      });
      if (claimed.count === 0) throw new Error("POLL_ALREADY_CLOSED");

      const created = await createEventRow(
        tx,
        {
          bandId,
          createdById: user.id,
          title: poll.title,
          type: poll.type,
          startsAt: option.startsAt,
          endsAt: option.endsAt,
          location: poll.location,
          locationId: poll.locationId,
          description: poll.description,
          participantIds,
        },
        lineupTemplate
      );

      const votes = option.votes.filter((v) => participantSet.has(v.userId));
      if (votes.length > 0) {
        await tx.availability.createMany({
          data: votes.map((v) => ({ eventId: created.id, userId: v.userId, status: v.status })),
        });
      }
      await tx.datePoll.update({ where: { id: pollId }, data: { eventId: created.id } });
      return created.id;
    });
  } catch (error) {
    if (error instanceof Error && error.message === "POLL_ALREADY_CLOSED") {
      redirect(pollPath(bandId, pollId));
    }
    throw error;
  }

  await notifyNewEvent({
    bandId,
    eventId,
    actorId: user.id,
    actorName: user.name ?? "",
    title: poll.title,
    startsAt: option.startsAt,
    locationLabel: poll.place?.name ?? poll.location,
  });

  revalidatePath(pollsPath(bandId));
  revalidatePath(`/bands/${bandId}/calendar`);
  redirect(`/bands/${bandId}/calendar/${eventId}`);
}

export async function closeDatePollAction(bandId: string, pollId: string) {
  const { user, membership, isFinanceAdmin } = await requireMembership(bandId);
  if (!getEnabledFeatures(membership.band).datePolls) return;
  const poll = await prisma.datePoll.findUnique({ where: { id: pollId, bandId }, select: { createdById: true } });
  if (!poll || !canManagePoll(membership.role, isFinanceAdmin, user.id, poll)) return;

  await prisma.datePoll.updateMany({
    where: { id: pollId, bandId, status: "OPEN" },
    data: { status: "CLOSED", closedAt: new Date() },
  });
  revalidatePath(pollPath(bandId, pollId));
  revalidatePath(pollsPath(bandId));
  revalidatePath(`/bands/${bandId}/calendar`);
}

/** Nur fuer ohne Termin abgeschlossene Umfragen - eine Umfrage mit Termin bleibt abgeschlossen. */
export async function reopenDatePollAction(bandId: string, pollId: string) {
  const { user, membership, isFinanceAdmin } = await requireMembership(bandId);
  if (!getEnabledFeatures(membership.band).datePolls) return;
  const poll = await prisma.datePoll.findUnique({ where: { id: pollId, bandId }, select: { createdById: true } });
  if (!poll || !canManagePoll(membership.role, isFinanceAdmin, user.id, poll)) return;

  await prisma.datePoll.updateMany({
    where: { id: pollId, bandId, status: "CLOSED", eventId: null },
    data: { status: "OPEN", closedAt: null },
  });
  revalidatePath(pollPath(bandId, pollId));
  revalidatePath(pollsPath(bandId));
  revalidatePath(`/bands/${bandId}/calendar`);
}

export async function deleteDatePollAction(bandId: string, pollId: string) {
  const { user, membership, isFinanceAdmin } = await requireMembership(bandId);
  if (!getEnabledFeatures(membership.band).datePolls) return;
  const poll = await prisma.datePoll.findUnique({ where: { id: pollId, bandId }, select: { createdById: true } });
  if (!poll || !canManagePoll(membership.role, isFinanceAdmin, user.id, poll)) return;

  await prisma.datePoll.delete({ where: { id: pollId } });
  revalidatePath(pollsPath(bandId));
  revalidatePath(`/bands/${bandId}/calendar`);
  redirect(pollsPath(bandId));
}
