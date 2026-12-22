import { addDays, endOfDay, isValid, parseISO } from "date-fns";

/** Hoechstzahl der Wiederholungen je Serie (zwei Jahre). */
const MAX_REPEATS = 104;

/**
 * Verschiebt einen Zeitpunkt um ganze Wochen. Gerechnet wird in Kalendertagen,
 * damit die Uhrzeit auch ueber eine Zeitumstellung hinweg gleich bleibt.
 */
export function shiftWeeks(date: Date, weeks: number) {
  return addDays(date, weeks * 7);
}

/**
 * Alle Termine einer woechentlichen Serie, der erste eingeschlossen. Der Tag
 * "until" ("yyyy-MM-dd" aus dem Formular) zaehlt vollstaendig mit.
 */
export function weeklyOccurrences(startsAt: Date, endsAt: Date, until: string | undefined) {
  const occurrences = [{ startsAt, endsAt }];
  const lastDay = until ? parseISO(until) : null;
  if (!lastDay || !isValid(lastDay)) return occurrences;

  const limit = endOfDay(lastDay);
  for (let week = 1; week <= MAX_REPEATS; week++) {
    const next = shiftWeeks(startsAt, week);
    if (next > limit) break;
    occurrences.push({ startsAt: next, endsAt: shiftWeeks(endsAt, week) });
  }
  return occurrences;
}
