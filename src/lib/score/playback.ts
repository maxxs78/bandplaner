import { isValidBpm, type Meter } from "@/lib/metronome";
import { beatQuarters, type ScoreTimeline } from "@/lib/score/timeline";
import type { StageTrack } from "@/lib/score/stage-score";
import type { StemRole } from "@/lib/stem-roles";

/** Tempo der Notendatei in der Zaehlweise des Songs. */
export function scoreBpm(timeline: ScoreTimeline, timeSignature: string | null, meter: Meter) {
  const bpm = Math.round(timeline.tempo / beatQuarters(timeSignature, meter));
  return isValidBpm(bpm) ? bpm : null;
}

/**
 * Manche Dateien zaehlen denselben Song doppelt oder halb so schnell (z. B. 190
 * statt 96 BPM). Ergebnis: Faktor vom Tempo des Songs auf die Zaehlweise der
 * Datei; 1, wenn sich die Tempi anders unterscheiden.
 */
export function countingFactor(timeline: ScoreTimeline, songBpm: number | null, timeSignature: string | null, meter: Meter) {
  if (!isValidBpm(songBpm)) return 1;
  const octaves = Math.log2(timeline.tempo / beatQuarters(timeSignature, meter) / songBpm);
  const whole = Math.round(octaves);
  return Math.abs(whole) === 1 && Math.abs(octaves - whole) < 0.15 ? 2 ** whole : 1;
}

/** Abweichungen zwischen Song und Notendatei, auf die hinzuweisen ist. */
export function scoreMismatch(timeline: ScoreTimeline, song: { bpm: number | null; timeSignature: string | null }, meter: Meter) {
  const played = song.timeSignature ?? timeline.timeSignature;
  const fileBpm = scoreBpm(timeline, played, meter);
  const signature = song.timeSignature?.replace(/\s/g, "") || null;
  return {
    counting: countingFactor(timeline, song.bpm, played, meter) !== 1,
    bpm: song.bpm !== null && fileBpm !== null && fileBpm !== song.bpm ? { file: fileBpm, song: song.bpm } : null,
    timeSignature:
      signature && signature !== timeline.timeSignature ? { file: timeline.timeSignature, song: signature } : null,
  };
}

/** Spur einer Person: die gespeicherte, sonst passend zu ihrer Bandrolle, sonst die erste mit Tabs. */
export function pickStageTrack(
  tracks: StageTrack[],
  saved: { name: string; index: number } | null,
  instruments: StemRole[]
): StageTrack {
  if (saved) {
    const same = tracks.filter((t) => t.name === saved.name);
    // Mehrere Spuren koennen gleich heissen, dann entscheidet die Stelle.
    const match = same.find((t) => t.index === saved.index) ?? same[0];
    if (match) return match;
  }
  for (const role of instruments) {
    const match = tracks.find((t) => t.role === role);
    if (match) return match;
  }
  return tracks.find((t) => t.tabs) ?? tracks[0];
}
