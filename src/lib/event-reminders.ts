import { addDays, endOfDay, startOfDay } from "date-fns";
import { prisma } from "@/lib/prisma";
import { hasNotificationChannel } from "@/lib/notification-channels";
import { absenceOverlapsOption } from "@/lib/date-polls";
import { notifyUsers } from "@/lib/notifications";
import { formatEventDate } from "@/lib/event-date";
import { isGuestAccessExpired } from "@/lib/guest-access";
import {
  EARLY_REMINDER_DAYS,
  MANUAL_COOLDOWN_MS,
  canRemind,
  dueReminderStage,
  isSendingTime,
} from "@/lib/reminder-rules";

const reminderEventSelect = {
  id: true,
  bandId: true,
  title: true,
  startsAt: true,
  endsAt: true,
  createdAt: true,
  location: true,
  place: { select: { name: true } },
  gigStatus: true,
  responseDeadline: true,
  lastManualReminderAt: true,
} as const;

type ReminderEvent = {
  id: string;
  bandId: string;
  title: string;
  startsAt: Date;
  endsAt: Date;
  location: string | null;
  place: { name: string } | null;
  responseDeadline: Date | null;
};

/**
 * Wer betroffen ist, noch Zugriff auf die Band hat und weder geantwortet noch
 * fuer den Zeitraum eine Abwesenheit eingetragen hat.
 */
export async function findOpenResponders(event: Pick<ReminderEvent, "id" | "bandId" | "startsAt" | "endsAt">) {
  const [participants, memberships, responses, absences] = await Promise.all([
    prisma.eventParticipant.findMany({ where: { eventId: event.id }, select: { userId: true } }),
    prisma.membership.findMany({
      where: { bandId: event.bandId },
      select: { userId: true, role: true, guestUntil: true },
    }),
    prisma.availability.findMany({ where: { eventId: event.id }, select: { userId: true } }),
    prisma.absence.findMany({
      where: { bandId: event.bandId },
      select: { userId: true, startDate: true, endDate: true },
    }),
  ]);
  const active = new Set(memberships.filter((m) => !isGuestAccessExpired(m)).map((m) => m.userId));
  const settled = new Set([...responses, ...absences.filter((a) => absenceOverlapsOption(a, event))].map((r) => r.userId));
  return participants.map((p) => p.userId).filter((id) => active.has(id) && !settled.has(id));
}

/** Rueckgabe: Personen, an die tatsaechlich eine Nachricht ging. */
function deliverReminder(event: ReminderEvent, userIds: string[], requestedBy?: { id: string; name: string }) {
  const location = event.place?.name ?? event.location;
  return notifyUsers({
    bandId: event.bandId,
    userIds,
    event: "RESPONSE_REMINDER",
    excludeUserId: requestedBy?.id,
    namespace: "calendar.reminders",
    buildMessage: (t, format) => ({
      subject: t("mailSubject", { title: event.title }),
      body: [
        requestedBy ? t("mailIntroManual", { name: requestedBy.name }) : t("mailIntro"),
        "",
        event.title,
        formatEventDate(format, event.startsAt),
        ...(location ? [location] : []),
        ...(event.responseDeadline
          ? ["", t("mailDeadline", { date: format.dateTime(event.responseDeadline, { dateStyle: "full" }) })]
          : []),
        "",
        t("mailOutro"),
      ].join("\n"),
    }),
    path: `/bands/${event.bandId}/calendar/${event.id}`,
  });
}

/**
 * Regelmaessiger Lauf (siehe instrumentation.ts). Je Person und Stufe wird VOR
 * dem Versand ein Eintrag angelegt, damit auch nach einem Neustart niemand
 * doppelt erinnert wird; bei Fehlschlag wird er wieder entfernt.
 */
export async function runDueReminders(now = new Date()) {
  if (!isSendingTime(now) || !(await hasNotificationChannel())) return 0;

  const events = await prisma.event.findMany({
    where: {
      startsAt: { gt: now },
      responseDeadline: { gte: startOfDay(now), lte: endOfDay(addDays(now, EARLY_REMINDER_DAYS)) },
      band: { communicationEnabled: true },
    },
    select: { ...reminderEventSelect, reminders: { select: { userId: true, stage: true } } },
  });

  let sent = 0;
  for (const event of events) {
    const stage = dueReminderStage(event, now);
    if (!stage) continue;
    const done = new Set(event.reminders.filter((r) => r.stage === stage).map((r) => r.userId));
    const userIds = (await findOpenResponders(event)).filter((id) => !done.has(id));
    if (userIds.length === 0) continue;

    await prisma.eventReminder.createMany({ data: userIds.map((userId) => ({ eventId: event.id, userId, stage })) });
    const reached = await deliverReminder(event, userIds);
    const missed = userIds.filter((id) => !reached.includes(id));
    if (missed.length > 0) {
      await prisma.eventReminder.deleteMany({ where: { eventId: event.id, stage, userId: { in: missed } } });
    }
    sent += reached.length;
  }
  return sent;
}

export type ManualReminderResult = { sent: number } | { error: "notPossible" | "tooSoon" | "failed" };

/** "Jetzt erinnern" am Termin. Rechte prueft die aufrufende Server Action. */
export async function sendManualReminder(
  bandId: string,
  eventId: string,
  requestedBy: { id: string; name: string },
  now = new Date()
): Promise<ManualReminderResult> {
  const event = await prisma.event.findUnique({ where: { id: eventId, bandId }, select: reminderEventSelect });
  if (!event || !canRemind(event, now) || !(await hasNotificationChannel())) return { error: "notPossible" };

  const userIds = (await findOpenResponders(event)).filter((id) => id !== requestedBy.id);
  if (userIds.length === 0) return { sent: 0 };

  // Sperre atomar setzen, damit ein Doppelklick nicht zwei Mails ausloest.
  const claimed = await prisma.event.updateMany({
    where: {
      id: eventId,
      OR: [
        { lastManualReminderAt: null },
        { lastManualReminderAt: { lt: new Date(now.getTime() - MANUAL_COOLDOWN_MS) } },
      ],
    },
    data: { lastManualReminderAt: now },
  });
  if (claimed.count === 0) return { error: "tooSoon" };

  const reached = await deliverReminder(event, userIds, requestedBy);
  if (reached.length === 0) {
    await prisma.event.update({
      where: { id: eventId },
      data: { lastManualReminderAt: event.lastManualReminderAt },
    });
    return { error: "failed" };
  }
  return { sent: reached.length };
}
