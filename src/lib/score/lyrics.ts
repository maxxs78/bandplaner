/**
 * Liedtext aus einer Notendatei: Zeilen und Silben mit ihren Zeiten in der Einheit
 * der ScoreTimeline. Bewusst ohne Browser- und Server-Importe.
 */
import { TICKS_PER_QUARTER, type TimelineBar } from "@/lib/score/timeline";

export type LyricSyllable = {
  text: string;
  /** Die naechste Silbe gehoert zum selben Wort. */
  joined: boolean;
  start: number;
  end: number;
};

export type LyricLine = {
  /** Songteil, der mit dieser Zeile beginnt. */
  section: string | null;
  /** Stelle des ersten Tons in timeline.bars. */
  bar: number;
  start: number;
  end: number;
  syllables: LyricSyllable[];
};

/** Note mit Text; texts enthaelt eine Silbe je Strophe, die Lage zaehlt ab Taktanfang. */
export type LyricBeat = { tick: number; duration: number; texts: string[] };

const EIGHTH = TICKS_PER_QUARTER / 8;
const MAX_WORDS = 9;

/**
 * Reiht den Text in gespielter Reihenfolge auf und teilt ihn in Zeilen. Notendateien
 * kennen keine Zeilenumbrueche: Getrennt wird an Pausen, Songteilen und grossen
 * Anfangsbuchstaben nach einer Luft, spaetestens nach MAX_WORDS Woertern.
 *
 * beatsOf: Noten mit Text eines Takts im Notenbild. Bei Wiederholungen gilt je
 * Durchgang die naechste Strophe, sofern der Takt eine hat.
 */
export function buildLyrics(
  bars: TimelineBar[],
  beatsOf: (index: number) => LyricBeat[],
  toTime: (tick: number) => number
): LyricLine[] {
  const lines: LyricLine[] = [];
  const passes = new Map<number, number>();
  // Ein Auftakt gehoert schon zum folgenden Songteil.
  const partAt = (tick: number) => bars.findLastIndex((b) => b.section !== null && b.startTick <= tick + TICKS_PER_QUARTER);
  let line: LyricLine | null = null;
  let linePart = -1;
  let words = 0;
  let previous: { end: number; joined: boolean } | null = null;

  bars.forEach((bar, position) => {
    const pass = passes.get(bar.index) ?? 0;
    passes.set(bar.index, pass + 1);
    const beats = beatsOf(bar.index);
    const verses = [...new Set(beats.flatMap((b) => b.texts.flatMap((text, v) => (text.trim() ? [v] : []))))].sort((a, b) => a - b);
    const verse = verses[Math.min(pass, verses.length - 1)];
    for (const beat of beats) {
      const raw = beat.texts[verse]?.replace(/\s+/g, " ").trim();
      // Nur Striche: Die Silbe davor wird weiter gehalten.
      if (!raw || /^[-_]+$/.test(raw)) continue;
      const from = bar.startTick + beat.tick;
      const to = Math.min(bar.endTick, from + beat.duration);
      const syllable = {
        text: raw.replace(/[-_]+$/, ""),
        joined: raw.endsWith("-"),
        start: toTime(from),
        end: toTime(to),
      };
      const gap = previous ? from - previous.end : 0;
      const part = partAt(from);
      const breaks =
        !line ||
        !previous ||
        (!previous.joined &&
          ((gap >= TICKS_PER_QUARTER && words > 1) ||
            (gap >= EIGHTH * 2 && words > 3) ||
            (gap >= EIGHTH && words > 3 && /^\p{Lu}/u.test(syllable.text)) ||
            (gap > 0 && part !== linePart) ||
            words >= MAX_WORDS));
      if (!line || breaks) {
        line = {
          section: part !== linePart && part >= 0 ? bars[part].section : null,
          bar: position,
          start: syllable.start,
          end: syllable.end,
          syllables: [],
        };
        lines.push(line);
        linePart = part;
        words = 0;
      }
      line.syllables.push(syllable);
      line.end = syllable.end;
      if (!syllable.joined) words++;
      previous = { end: to, joined: syllable.joined };
    }
  });
  return lines;
}

export type LyricPlace = {
  line: number;
  /** Zuletzt begonnene Silbe der Zeile, -1 = noch keine. */
  syllable: number;
  /** Diese Silbe klingt gerade. */
  sounding: boolean;
  /** Alles gesungen. */
  over: boolean;
};

/** Zeile, die gerade gesungen wird oder als naechste kommt. */
export function lyricAt(lines: LyricLine[], time: number): LyricPlace | null {
  if (lines.length === 0) return null;
  const next = lines.findIndex((l) => time < l.end);
  const line = next < 0 ? lines.length - 1 : next;
  const { syllables } = lines[line];
  const syllable = syllables.findLastIndex((s) => s.start <= time);
  return { line, syllable, sounding: syllable >= 0 && time < syllables[syllable].end, over: next < 0 };
}
