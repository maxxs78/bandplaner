import { addDays, differenceInCalendarDays, isValid, parseISO } from "date-fns";

/**
 * Reine Regeln fuer Termin-Erinnerungen, ohne Datenbank und Versand. Alle
 * Tagesangaben gelten wie die Terminzeiten in der Zeitzone des Servers.
 */

/** Tage vor Fristende, an denen frueher erinnert wird; am letzten Tag folgt die zweite. */
export const EARLY_REMINDER_DAYS = 2;
/** Erinnerungen nur tagsueber verschicken. */
const SEND_FROM_HOUR = 8;
const SEND_UNTIL_HOUR = 20;
const HOUR = 60 * 60 * 1000;
/** Nach dem Anlegen kam gerade erst die Mail zum neuen Termin. */
const MIN_EVENT_AGE_MS = 24 * HOUR;
/** Abstand zwischen einer manuellen und der naechsten automatischen Erinnerung. */
const MANUAL_GRACE_MS = 24 * HOUR;
/** Sperre gegen mehrfaches manuelles Erinnern. */
export const MANUAL_COOLDOWN_MS = 12 * HOUR;

export type ReminderStage = 1 | 2;

export function isSendingTime(now: Date) {
  return now.getHours() >= SEND_FROM_HOUR && now.getHours() < SEND_UNTIL_HOUR;
}

export function dueReminderStage(
  event: {
    startsAt: Date;
    createdAt: Date;
    responseDeadline: Date | null;
    lastManualReminderAt: Date | null;
    gigStatus: string | null;
  },
  now: Date
): ReminderStage | null {
  if (!event.responseDeadline || !canRemind(event, now)) return null;
  if (now.getTime() - event.createdAt.getTime() < MIN_EVENT_AGE_MS) return null;
  if (event.lastManualReminderAt && now.getTime() - event.lastManualReminderAt.getTime() < MANUAL_GRACE_MS) {
    return null;
  }
  const daysLeft = differenceInCalendarDays(event.responseDeadline, now);
  if (daysLeft < 0 || daysLeft > EARLY_REMINDER_DAYS) return null;
  return daysLeft === 0 ? 2 : 1;
}

/** Zu vergangenen, abgesagten oder erledigten Terminen wird nie erinnert. */
export function canRemind(event: { startsAt: Date; gigStatus: string | null }, now: Date) {
  return event.startsAt > now && event.gigStatus !== "CANCELLED" && event.gigStatus !== "DONE";
}

/** "yyyy-MM-dd" aus dem Formular -> Ende dieses Tages; null bei leerer/ungueltiger Angabe. */
export function parseDeadline(value: string | undefined): Date | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = parseISO(`${value}T23:59:00`);
  return isValid(date) ? date : null;
}

/** Bei woechentlichen Serien wandert die Frist mit dem jeweiligen Termin mit. */
export function deadlineForOccurrence(deadline: Date | null, weekIndex: number) {
  return deadline ? addDays(deadline, weekIndex * 7) : null;
}
