/**
 * Auswertung der Metronom-Einstellungen eines Songs: Taktart, Zaehlweise,
 * Betonungsmuster und Unterteilung. Einzige Stelle dafuer - Songkarte,
 * Uebungsmodus und Server-Aktion nutzen dieselben Regeln, sonst klickt
 * derselbe Song an zwei Orten verschieden.
 *
 * Bewusst ohne Browser- und Server-Importe.
 */

export const MIN_BPM = 20;
export const MAX_BPM = 400;
export const MAX_BEATS = 16;
export const SUBDIVISIONS = [1, 2, 3, 4] as const;

/** 2 = betont, 1 = normal, 0 = stumm. */
export type BeatLevel = 0 | 1 | 2;
export type ClickBeatUnit = "DOTTED" | null;

export type Meter = {
  /** Zaehlzeiten je Takt (bei DOTTED in 6/8 also 2). */
  beats: number;
  pattern: BeatLevel[];
  /** Klicks je Zaehlzeit. */
  subdivision: number;
  /** 6/8, 9/8 oder 12/8 - nur dort ist die Zaehlweise waehlbar. */
  compound: boolean;
  beatUnit: ClickBeatUnit;
  /** Ein gespeichertes Muster passt nicht (mehr) zur Taktart und wird ignoriert. */
  patternMismatch: boolean;
  /** "missing"/"invalid": keine bzw. keine lesbare Taktart - es gilt 4/4. */
  timeSignatureStatus: "ok" | "missing" | "invalid";
};

export function isValidBpm(bpm: number | null | undefined): bpm is number {
  return typeof bpm === "number" && Number.isInteger(bpm) && bpm >= MIN_BPM && bpm <= MAX_BPM;
}

/** Zaehler der Taktart (Freitextfeld); null, wenn nicht lesbar. */
function parseNumerator(timeSignature?: string | null) {
  const n = Number(String(timeSignature ?? "").split("/")[0]);
  return Number.isFinite(n) && n >= 1 && n <= MAX_BEATS ? Math.round(n) : null;
}

export function isCompoundMeter(timeSignature?: string | null) {
  return /^\s*(6|9|12)\s*\/\s*8\s*$/.test(timeSignature ?? "");
}

/** Nur die erste Zaehlzeit betont. */
export function defaultPattern(beats: number): BeatLevel[] {
  return Array.from({ length: beats }, (_, i) => (i === 0 ? 2 : 1));
}

export function resolveMeter(input: {
  timeSignature?: string | null;
  clickPattern?: string | null;
  clickSubdivision?: number | null;
  clickBeatUnit?: string | null;
}): Meter {
  const compound = isCompoundMeter(input.timeSignature);
  const beatUnit: ClickBeatUnit = compound && input.clickBeatUnit === "DOTTED" ? "DOTTED" : null;
  const parsed = parseNumerator(input.timeSignature);
  const numerator = parsed ?? 4;
  const beats = beatUnit === "DOTTED" ? numerator / 3 : numerator;
  const stored = input.clickPattern || null;
  const fits = stored !== null && stored.length === beats && /^[012]+$/.test(stored);
  const subdivision = (SUBDIVISIONS as readonly number[]).includes(input.clickSubdivision ?? 0)
    ? (input.clickSubdivision as number)
    : 1;
  return {
    beats,
    pattern: fits ? stored.split("").map((c) => Number(c) as BeatLevel) : defaultPattern(beats),
    subdivision,
    compound,
    beatUnit,
    patternMismatch: stored !== null && !fits,
    timeSignatureStatus: !input.timeSignature?.trim() ? "missing" : parsed === null ? "invalid" : "ok",
  };
}

/**
 * Bringt die Einstellungen in die gespeicherte Form: Standardwerte werden null,
 * Unpassendes faellt weg - so bleiben unveraenderte Songs auch in der Datenbank
 * unveraendert.
 */
export function toStoredClickSettings(input: Parameters<typeof resolveMeter>[0]) {
  const meter = resolveMeter(input);
  const pattern = meter.pattern.join("");
  return {
    clickPattern: pattern === defaultPattern(meter.beats).join("") ? null : pattern,
    clickSubdivision: meter.subdivision === 1 ? null : meter.subdivision,
    clickBeatUnit: meter.beatUnit,
  };
}

/** Antippen einer Zaehlzeit: betont -> normal -> stumm -> betont. */
export function nextBeatLevel(level: BeatLevel): BeatLevel {
  return level === 2 ? 1 : level === 1 ? 0 : 2;
}

// Zwei Schlaege beim langsamsten erlaubten Tempo liegen 3 s auseinander.
const TAP_TIMEOUT_MS = (60 / MIN_BPM) * 1000 + 100;
const TAP_WINDOW = 8;

/**
 * Tap-Tempo: ergaenzt die bisherigen Zeitpunkte (ms) um einen neuen. Nach einer
 * laengeren Pause beginnt die Messung von vorn. bpm ist erst ab zwei Tipps gesetzt.
 */
export function addTap(taps: number[], now: number): { taps: number[]; bpm: number | null } {
  const last = taps[taps.length - 1];
  const next =
    last === undefined || now - last > TAP_TIMEOUT_MS ? [now] : [...taps, now].slice(-TAP_WINDOW);
  if (next.length < 2) return { taps: next, bpm: null };
  const interval = (next[next.length - 1] - next[0]) / (next.length - 1);
  const bpm = Math.round(60000 / interval);
  return { taps: next, bpm: Math.max(MIN_BPM, Math.min(MAX_BPM, bpm)) };
}
