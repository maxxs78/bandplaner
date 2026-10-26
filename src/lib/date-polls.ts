import { endOfDay, startOfDay } from "date-fns";

export type PollAnswer = "YES" | "MAYBE" | "NO";

export type OptionTally = { yes: number; maybe: number; no: number };

export function tallyVotes(votes: { status: string }[]): OptionTally {
  const tally: OptionTally = { yes: 0, maybe: 0, no: 0 };
  for (const vote of votes) {
    if (vote.status === "YES") tally.yes += 1;
    else if (vote.status === "MAYBE") tally.maybe += 1;
    else if (vote.status === "NO") tally.no += 1;
  }
  return tally;
}

/**
 * Bewertung einer Option: Zusagen zaehlen doppelt, "Vielleicht" einfach, Absagen
 * gar nicht. So gewinnt eine Option, bei der moeglichst alle koennten (3x Ja,
 * 3x Vielleicht = 9) vor einer, bei der es knapp nicht fuer alle reicht
 * (4x Ja, 2x Nein = 8).
 */
export function optionScore(tally: OptionTally) {
  return tally.yes * 2 + tally.maybe;
}

/**
 * IDs der aktuell besten Option(en) - bei Gleichstand alle. Optionen ohne eine
 * einzige positive Stimme werden nie hervorgehoben.
 */
export function bestOptionIds(options: { id: string; tally: OptionTally }[]): Set<string> {
  let best = 0;
  for (const option of options) best = Math.max(best, optionScore(option.tally));
  if (best === 0) return new Set();
  return new Set(options.filter((o) => optionScore(o.tally) === best).map((o) => o.id));
}

/**
 * Ueberschneidet eine Abwesenheit (taggenau, also inklusive des letzten
 * Abwesenheitstages) den Zeitraum einer Terminoption?
 */
export function absenceOverlapsOption(
  absence: { startDate: Date; endDate: Date },
  option: { startsAt: Date; endsAt: Date }
) {
  return startOfDay(absence.startDate) <= option.endsAt && endOfDay(absence.endDate) >= option.startsAt;
}

export const MAX_POLL_OPTIONS = 20;

type VotedOption = { votes: { userId: string }[] };

/** Hat die Person bei jeder Terminoption der Umfrage eine Antwort abgegeben? */
export function hasAnsweredAll(options: VotedOption[], userId: string) {
  return options.length > 0 && options.every((o) => o.votes.some((v) => v.userId === userId));
}

/** Anzahl der stimmberechtigten Personen, die bei jeder Option geantwortet haben. */
export function countCompleteVoters(options: VotedOption[], voterIds: Iterable<string>) {
  let count = 0;
  for (const id of voterIds) if (hasAnsweredAll(options, id)) count += 1;
  return count;
}
