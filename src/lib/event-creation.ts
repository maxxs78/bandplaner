import { getFormatter } from "next-intl/server";
import { prisma } from "@/lib/prisma";
import { notifyBand } from "@/lib/notifications";
import type { Prisma, EventType, GigStatus } from "@/generated/prisma/client";

/**
 * Gemeinsamer Baustein fuer das Anlegen eines Termins: Das Terminformular
 * (calendar/actions.ts) und das Festlegen einer Terminumfrage (calendar/polls/actions.ts)
 * legen Termine ueber dieselbe Logik an, damit Teilnehmer, die vorbelegte Gig-Besetzung
 * und der Standard-Gig-Status an beiden Stellen identisch ausfallen.
 */

export type NewEventRow = {
  bandId: string;
  createdById: string;
  title: string;
  type: EventType;
  startsAt: Date;
  endsAt: Date;
  location: string | null;
  locationId: string | null;
  description: string | null;
  seriesId?: string | null;
  arrivalAt?: Date | null;
  soundcheckAt?: Date | null;
  technicalRequirements?: string | null;
  gigStatus?: GigStatus | null;
  participantIds: string[];
};

/** Vorlage fuer die Besetzung eines Gigs aus dem Rollen-Katalog der Band (leer bei anderen Terminarten). */
export async function loadLineupTemplate(bandId: string, type: EventType | string) {
  if (type !== "GIG") return [];
  return prisma.bandLineupRole.findMany({ where: { bandId }, orderBy: { order: "asc" } });
}

export type LineupTemplate = Awaited<ReturnType<typeof loadLineupTemplate>>;

/** Legt einen Termin samt Teilnehmern und (bei Gigs) vorbelegter Besetzung innerhalb einer Transaktion an. */
export async function createEventRow(
  tx: Prisma.TransactionClient,
  input: NewEventRow,
  lineupTemplate: LineupTemplate
) {
  const created = await tx.event.create({
    data: {
      bandId: input.bandId,
      title: input.title,
      type: input.type,
      startsAt: input.startsAt,
      endsAt: input.endsAt,
      location: input.location,
      locationId: input.locationId,
      description: input.description,
      seriesId: input.seriesId ?? null,
      createdById: input.createdById,
      arrivalAt: input.arrivalAt ?? null,
      soundcheckAt: input.soundcheckAt ?? null,
      technicalRequirements: input.technicalRequirements ?? null,
      gigStatus: input.type === "GIG" ? (input.gigStatus ?? "INQUIRY") : null,
    },
  });
  if (input.participantIds.length > 0) {
    await tx.eventParticipant.createMany({
      data: input.participantIds.map((userId) => ({ eventId: created.id, userId })),
    });
  }
  if (lineupTemplate.length > 0) {
    await tx.eventLineupEntry.createMany({
      data: lineupTemplate.map((role) => ({
        eventId: created.id,
        role: role.name,
        order: role.order,
        assignedToId: role.defaultAssigneeId,
      })),
    });
  }
  return created;
}

/** Benachrichtigt die Band ueber einen neu angelegten Termin (Mailversand siehe notifications.ts). */
export async function notifyNewEvent(options: {
  bandId: string;
  eventId: string;
  actorId: string;
  actorName: string;
  title: string;
  startsAt: Date;
  locationLabel: string | null;
  occurrenceCount?: number;
}) {
  const count = options.occurrenceCount ?? 1;
  await notifyBand({
    bandId: options.bandId,
    event: "NEW_EVENT",
    excludeUserId: options.actorId,
    namespace: "calendar.actions",
    buildMessage: (t, format) => ({
      subject: t("notifyNewEventSubject", { title: options.title }),
      body: t("notifyNewEventBody", {
        name: options.actorName,
        title: options.title,
        date: formatEventDate(format, options.startsAt),
        locationSuffix: options.locationLabel ? t("locationSuffix", { location: options.locationLabel }) : "",
        seriesNote: count > 1 ? t("weeklySeriesNote", { count }) : "",
      }),
    }),
    path: `/bands/${options.bandId}/calendar/${options.eventId}`,
  });
}

export function formatEventDate(format: Awaited<ReturnType<typeof getFormatter>>, date: Date) {
  return format.dateTime(date, { dateStyle: "full", timeStyle: "short" });
}
