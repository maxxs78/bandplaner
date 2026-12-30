/**
 * Abgleich einer Aufnahme mit Noten: Gesetzt werden Taktanfaenge. Ein
 * Sync-Punkt ordnet dem n-ten gespielten Takt (Wiederholungen zaehlen mit)
 * seine Zeit in der Aufnahme zu; n = Anzahl der Takte steht fuer das Songende.
 *
 * Bewusst ohne Browser-, Server- und Bibliotheks-Importe.
 */
import type { Meter } from "@/lib/metronome";
import { barBeats, TICKS_PER_QUARTER, type ScoreTimeline } from "@/lib/score/timeline";

/** Gespielter Takt; Zeiten in Millisekunden beim notierten Tempo. */
export type PlayedBar = {
  /** Takt im Notenbild, ab 0. */
  index: number;
  /** Der wievielte Durchgang dieses Takts, ab 0. */
  pass: number;
  startMs: number;
  endMs: number;
  startTick: number;
  endTick: number;
  numerator: number;
  denominator: number;
};

export type SyncPoints = {
  /** [Stelle in der gespielten Reihenfolge, Millisekunden], aufsteigend. */
  anchors: [number, number][];
  /** Gleichmaessiges Tempo ueber alle Punkte statt jedem Punkt zu folgen. */
  steady: boolean;
};

/** Fertiges Taktraster einer Aufnahme: Beginn (ms), Zaehler, Nenner und Laenge in Vierteln je Takt. */
export type BarGrid = { bars: [number, number, number, number][]; endMs: number };

/** Mindestabstand zweier Sync-Punkte. */
const MIN_GAP_MS = 20;
const MAX_BARS = 5000;
const MAX_MS = 6 * 60 * 60 * 1000;

type LinePoint = { bar: number; x: number; y: number };

/** Steigung der Ausgleichsgeraden: Aufnahmezeit je Zeit in den Noten. */
function slope(points: LinePoint[]) {
  if (points.length < 2) return 1;
  const mean = (key: "x" | "y") => points.reduce((sum, p) => sum + p[key], 0) / points.length;
  const mx = mean("x");
  const my = mean("y");
  return (
    points.reduce((sum, p) => sum + (p.x - mx) * (p.y - my), 0) / points.reduce((sum, p) => sum + (p.x - mx) ** 2, 0)
  );
}

/** Stuetzpunkte von der Zeit in den Noten (x) zur Zeit in der Aufnahme (y), vom ersten Takt bis zum Songende. */
function syncLine(bars: PlayedBar[], { anchors, steady }: SyncPoints): LinePoint[] {
  const count = bars.length;
  const total = bars[count - 1].endMs;
  const points = anchors
    .filter(([bar]) => bar <= count)
    .map(([bar, y]) => ({ bar, x: bar < count ? bars[bar].startMs : total, y }));
  if (points.length === 0) return [{ bar: 0, x: 0, y: 0 }, { bar: count, x: total, y: total }];
  if (steady) {
    const k = slope(points);
    const start = points.reduce((sum, p) => sum + p.y - p.x * k, 0) / points.length;
    return [{ bar: 0, x: 0, y: start }, { bar: count, x: total, y: start + total * k }];
  }
  // Vor dem ersten und nach dem letzten Punkt geht es im Tempo der benachbarten Takte weiter.
  const line = [...points];
  const first = points[0];
  const last = points[points.length - 1];
  if (first.bar > 0) line.unshift({ bar: 0, x: 0, y: first.y - first.x * slope(points.slice(0, 9)) });
  if (last.bar < count) line.push({ bar: count, x: total, y: last.y + (total - last.x) * slope(points.slice(-9)) });
  return line;
}

/** Zeit aller Taktanfaenge und des Songendes in der Aufnahme (ms). */
export function syncedBarTimes(bars: PlayedBar[], points: SyncPoints): number[] {
  if (bars.length === 0) return [];
  const line = syncLine(bars, points);
  let segment = 0;
  return [...bars.map((b) => b.startMs), bars[bars.length - 1].endMs].map((x) => {
    while (segment < line.length - 2 && x >= line[segment + 1].x) segment++;
    const a = line[segment];
    const b = line[segment + 1];
    return b.x > a.x ? a.y + ((x - a.x) * (b.y - a.y)) / (b.x - a.x) : a.y;
  });
}

/** Punkte in der Form der Notenbibliothek: Takt im Notenbild, Durchgang und Lage im Takt (0 oder 1). */
export function flatSyncPoints(bars: PlayedBar[], points: SyncPoints) {
  if (bars.length === 0) return [];
  return syncLine(bars, points).map(({ bar, y }) => {
    const { index, pass } = bars[Math.min(bar, bars.length - 1)];
    return { barIndex: index, barOccurence: pass, barPosition: bar < bars.length ? 0 : 1, millisecondOffset: y };
  });
}

export function barGrid(bars: PlayedBar[], times: number[]): BarGrid {
  const round = (value: number) => Math.round(value * 100) / 100;
  return {
    bars: bars.map((b, i) => [
      round(times[i]),
      b.numerator,
      b.denominator,
      (b.endTick - b.startTick) / TICKS_PER_QUARTER,
    ]),
    endMs: round(times[bars.length]),
  };
}

// --- Bearbeiten ---------------------------------------------------------------

export type Anchors = ReadonlyMap<number, number>;

export const sortedAnchors = (anchors: Anchors) => [...anchors].sort((a, b) => a[0] - b[0]) as [number, number][];

/** Setzt einen Punkt; Punkte, die danach in falscher Reihenfolge laegen, entfallen. */
export function setAnchor(anchors: Anchors, bar: number, ms: number): Anchors {
  const next = new Map([...anchors].filter(([i, y]) => !((i < bar && y >= ms) || (i > bar && y <= ms))));
  return next.set(bar, Math.max(0, Math.round(ms)));
}

/** Verschiebt einen Punkt, hoechstens bis an seine Nachbarn. */
export function moveAnchor(anchors: Anchors, bar: number, ms: number): Anchors {
  let low = 0;
  let high = Infinity;
  for (const [i, y] of anchors) {
    if (i < bar) low = Math.max(low, y + MIN_GAP_MS);
    if (i > bar) high = Math.min(high, y - MIN_GAP_MS);
  }
  return new Map(anchors).set(bar, Math.round(Math.max(low, Math.min(high, ms))));
}

/** Verschiebt alle Punkte; der erste bleibt im positiven Bereich. */
export function shiftAnchors(anchors: Anchors, by: number): Anchors {
  if (anchors.size === 0) return new Map([[0, Math.max(0, by)]]);
  const shift = Math.max(by, -Math.min(...anchors.values()));
  return new Map([...anchors].map(([i, y]) => [i, y + shift]));
}

/** Schaetzung: Ton beginnt mit Takt 1 und endet mit dem Song, letzteres nur bei plausiblem Tempo. */
export function guessAnchors(bars: PlayedBar[], sound: { from: number; to: number }): Anchors {
  const total = bars[bars.length - 1].endMs;
  const ratio = (sound.to - sound.from) / total;
  const anchors = new Map([[0, Math.round(sound.from)]]);
  if (ratio > 0.8 && ratio < 1.25) anchors.set(bars.length, Math.round(sound.to));
  return anchors;
}

/** Welcher Taktanfang ist beim naechsten Antippen gemeint? */
export function tapTarget(times: number[], ms: number, anchorCount: number, lastTap: number | null) {
  const last = times.length - 2;
  if (anchorCount === 0) return 0;
  let i = 0;
  while (i < last && ms >= times[i + 1]) i++;
  const place = i + (ms - times[i]) / (times[i + 1] - times[i]);
  if (lastTap !== null && (anchorCount < 2 || Math.abs(place - lastTap - 1) < 1)) return Math.min(lastTap + 1, last);
  return Math.min(Math.max(0, Math.round(place)), last);
}

// --- Pruefen und Lesen --------------------------------------------------------

const isTime = (value: unknown): value is number => typeof value === "number" && Math.abs(value) <= MAX_MS;

/** Gepruefte Sync-Punkte, null bei ungueltigen Angaben. */
export function toSyncPoints(anchors: unknown, steady: unknown): SyncPoints | null {
  if (!Array.isArray(anchors) || anchors.length === 0 || anchors.length > MAX_BARS + 1) return null;
  const points: [number, number][] = [];
  for (const entry of anchors) {
    if (!Array.isArray(entry)) return null;
    const [bar, ms] = entry;
    const previous = points[points.length - 1];
    if (!Number.isInteger(bar) || bar < 0 || bar > MAX_BARS || !isTime(ms) || ms < 0) return null;
    if (previous && (bar <= previous[0] || ms <= previous[1])) return null;
    points.push([bar, ms]);
  }
  return { anchors: points, steady: steady === true };
}

/** Geprueftes Taktraster, null bei ungueltigen Angaben. */
export function toBarGrid(value: unknown): BarGrid | null {
  const { bars, endMs } = (value ?? {}) as { bars?: unknown; endMs?: unknown };
  if (!Array.isArray(bars) || bars.length === 0 || bars.length > MAX_BARS || !isTime(endMs)) return null;
  const grid: BarGrid["bars"] = [];
  for (const entry of bars) {
    if (!Array.isArray(entry)) return null;
    const [ms, numerator, denominator, quarters] = entry;
    if (!isTime(ms) || (grid.length > 0 && ms <= grid[grid.length - 1][0])) return null;
    if (!Number.isInteger(numerator) || numerator < 1 || numerator > 64) return null;
    if (![1, 2, 4, 8, 16, 32, 64].includes(denominator)) return null;
    if (typeof quarters !== "number" || !(quarters > 0) || quarters > 256) return null;
    grid.push([ms, numerator, denominator, quarters]);
  }
  return endMs > grid[grid.length - 1][0] ? { bars: grid, endMs } : null;
}

// --- Klick und Vorzaehler -----------------------------------------------------

/** Taktraster als Ablauf mit Zeiten in Sekunden der Aufnahme, passend zu timelineBeats(). */
export function gridTimeline({ bars, endMs }: BarGrid): ScoreTimeline {
  let tick = 0;
  const list = bars.map(([ms, numerator, denominator, quarters], index) => {
    const startTick = tick;
    tick += quarters * TICKS_PER_QUARTER;
    return {
      index,
      start: ms / 1000,
      end: (bars[index + 1]?.[0] ?? endMs) / 1000,
      startTick,
      endTick: tick,
      numerator,
      denominator,
      section: null,
      drums: false,
    };
  });
  const convert = (value: number, from: "tick" | "time") => {
    let i = 0;
    while (i < list.length - 1 && value >= (from === "tick" ? list[i].endTick : list[i].end)) i++;
    const { start, end, startTick, endTick } = list[i];
    return from === "tick"
      ? start + ((value - startTick) / (endTick - startTick)) * (end - start)
      : startTick + ((value - start) / (end - start)) * (endTick - startTick);
  };
  const [, numerator, denominator] = bars[0];
  return {
    bars: list,
    drums: [],
    duration: endMs / 1000,
    tempo: (tick / TICKS_PER_QUARTER / (endMs - bars[0][0])) * 60000,
    timeSignature: `${numerator}/${denominator}`,
    toTime: (value) => convert(value, "tick"),
    toTick: (value) => convert(value, "time"),
  };
}

/**
 * Vorzaehler vor einer Stelle (Sekunden): ein Takt in Taktart und Tempo des
 * Takts, in dem sie liegt, oder "requested" Zaehlzeiten. Die Klicks liegen auf
 * dem Raster der Aufnahme, auch wenn sie mitten im Takt beginnt. Vor Takt 1
 * fuehren sie auf Takt 1 hin und laufen dann ueber die Stille am Anfang hinweg.
 * Ergebnis: Abstand zur Stelle in Sekunden (meist negativ) und Betonung.
 */
export function countInBefore(
  timeline: ScoreTimeline,
  meter: Pick<Meter, "beatUnit">,
  position: number,
  requested: number | null
): { time: number; accent: boolean }[] {
  const { bars } = timeline;
  if (bars.length === 0) return [];
  const lead = bars[0].start - position;
  if (lead > 0) {
    return countInBefore(timeline, meter, bars[0].start, requested).map((b) => ({ ...b, time: b.time + lead }));
  }
  // Kleine Rundungsfehler duerfen nicht den Takt davor treffen.
  let i = 0;
  while (i < bars.length - 1 && position >= bars[i + 1].start - 0.015) i++;
  const bar = bars[i];
  const { count, ticks } = barBeats(bar, meter.beatUnit);
  const played = (bar.endTick - bar.startTick) / ticks;
  const beatSec = (bar.end - bar.start) / played;
  // Ein Auftakt endet mit der letzten Zaehlzeit seines Takts.
  const missing = i === 0 ? Math.max(0, count - played) : 0;
  const place = missing + (position - bar.start) / beatSec;
  const next = Math.ceil(place - Math.min(0.1, 0.015 / beatSec));
  const wanted = requested && requested > 0 ? requested : count;
  const beats = Array.from({ length: wanted }, (_, n) => next - wanted + n);
  const hasOne = beats.some((beat) => beat % count === 0);
  return beats.map((beat, n) => ({
    time: (beat - place) * beatSec,
    accent: hasOne ? beat % count === 0 : n === 0,
  }));
}
