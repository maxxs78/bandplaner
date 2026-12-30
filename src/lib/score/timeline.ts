/**
 * Ablauf einer Notendatei in gespielter Reihenfolge (Wiederholungen
 * ausgeschrieben), unabhaengig von der Notenbibliothek. Zeiten in Sekunden beim
 * notierten Tempo; ein anderes Tempo ist nur ein Faktor darauf.
 *
 * Bewusst ohne Browser- und Server-Importe.
 */
import { defaultPattern, isCompoundMeter, type BeatLevel, type Meter } from "@/lib/metronome";

export type TimelineBar = {
  /** Takt im Notenbild, ab 0. */
  index: number;
  start: number;
  end: number;
  startTick: number;
  endTick: number;
  numerator: number;
  denominator: number;
  /** Name des Songteils, der hier beginnt; null auch bei weiteren Durchgaengen durch ein Wiederholungszeichen. */
  section: string | null;
  /** In diesem Takt klingt Schlagzeug. */
  drums: boolean;
};

export type DrumNote = { time: number; key: number; velocity: number };

export type ScoreTimeline = {
  bars: TimelineBar[];
  drums: DrumNote[];
  duration: number;
  /** Notiertes Grundtempo in Vierteln pro Minute. */
  tempo: number;
  timeSignature: string;
  toTime(tick: number): number;
  toTick(time: number): number;
};

/** Viertel je Tick-Einheit der Bibliothek. */
export const TICKS_PER_QUARTER = 960;

/** beat: Zaehlzeit im Takt ab 0; bar: Stelle in timeline.bars. */
export type TimelineBeat = { time: number; beat: number; bar: number; level: BeatLevel; subs: number[] };

/** Laenge einer Zaehlzeit in Vierteln, so wie das Tempo des Songs sie zaehlt. */
export function beatQuarters(timeSignature: string | null | undefined, meter: Pick<Meter, "beatUnit">) {
  if (meter.beatUnit === "DOTTED") return 1.5;
  const denominator = Number(String(timeSignature ?? "").split("/")[1]);
  return [1, 2, 4, 8, 16, 32].includes(denominator) ? 4 / denominator : 1;
}

export function barBeats(bar: TimelineBar, beatUnit: Meter["beatUnit"]) {
  const dotted = beatUnit === "DOTTED" && isCompoundMeter(`${bar.numerator}/${bar.denominator}`);
  return dotted
    ? { count: bar.numerator / 3, ticks: TICKS_PER_QUARTER * 1.5 }
    : { count: bar.numerator, ticks: (TICKS_PER_QUARTER * 4) / bar.denominator };
}

/**
 * Zaehlzeiten aller Takte. Betonungsmuster und Unterteilung des Songs gelten in
 * allen Takten, zu deren Laenge das Muster passt.
 */
export function timelineBeats(timeline: ScoreTimeline, meter: Pick<Meter, "pattern" | "subdivision" | "beatUnit">) {
  const beats: TimelineBeat[] = [];
  timeline.bars.forEach((bar, index) => {
    const { count, ticks } = barBeats(bar, meter.beatUnit);
    const pattern = meter.pattern.length === count ? meter.pattern : defaultPattern(count);
    // Ein Auftakt ist kuerzer als sein Takt und endet mit dessen letzter Zaehlzeit.
    const missing = index === 0 ? Math.max(0, count * ticks - (bar.endTick - bar.startTick)) : 0;
    for (let beat = 0; beat < count; beat++) {
      const tick = bar.startTick - missing + beat * ticks;
      if (tick < bar.startTick - 1 || tick >= bar.endTick - 1) continue;
      const subs: number[] = [];
      for (let i = 1; i < meter.subdivision; i++) subs.push(timeline.toTime(tick + (i * ticks) / meter.subdivision));
      beats.push({ time: timeline.toTime(tick), beat, bar: index, level: pattern[beat], subs });
    }
  });
  return beats;
}

/**
 * Vorzaehler vor dem ersten Takt: Zeiten (negativ) und angezeigte Zaehlzeit.
 * Zaehlt einen Takt oder die ausdruecklich gewuenschte Anzahl, bei bars = 2 immer
 * zwei Takte; ein Auftakt ergaenzt den letzten Takt.
 */
export function countInBeats(
  timeline: ScoreTimeline,
  meter: Pick<Meter, "beatUnit">,
  requested: number | null,
  bars: 1 | 2 = 1
): { time: number; beat: number }[] {
  const first = timeline.bars[0];
  if (!first) return [];
  const { count, ticks } = barBeats(first, meter.beatUnit);
  const length = first.endTick - first.startTick;
  const pickup = length < count * ticks - 1 ? length / ticks : 0;
  let wanted = requested && requested > 0 && bars === 1 ? requested : 0;
  if (!wanted) {
    wanted = Math.ceil(count - pickup);
    if (wanted < 2 || bars === 2) wanted += count;
  }
  const beatSec = timeline.toTime(first.startTick + ticks) - timeline.toTime(first.startTick);
  // Raster an der ersten vollen Eins ausrichten, damit ein Auftakt richtig sitzt.
  const downbeat = pickup * beatSec;
  const skipped = Math.floor(pickup + 0.001);
  return Array.from({ length: wanted }, (_, i) => ({ time: downbeat - (skipped + wanted - i) * beatSec, beat: i % count }));
}

/** Songteil an einer Stelle und der naechste mit Abstand in Takten. */
export function sectionsAt(timeline: ScoreTimeline, position: number) {
  const { bars } = timeline;
  let current: string | null = null;
  for (let i = Math.min(position, bars.length - 1); i >= 0 && current === null; i--) current = bars[i].section;
  for (let i = position + 1; i < bars.length; i++) {
    if (bars[i].section !== null) return { current, next: { name: bars[i].section!, bars: i - position } };
  }
  return { current, next: null };
}
