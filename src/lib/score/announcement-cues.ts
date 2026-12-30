import type { ScoreTimeline } from "@/lib/score/timeline";

/** Gesprochene Ansagen. numbers: "eins", "zwei", "drei"; je Songteil "Refrain in" und "Refrain". */
export type AnnouncementClips = {
  numbers: AudioBuffer[];
  sections: Map<string, { soon: AudioBuffer; now: AudioBuffer }>;
};

/** time: Stelle im Song (Sekunden beim notierten Tempo). */
export type AnnouncementCue = { id: string; time: number; buffer: AudioBuffer };

/** Pause zwischen dem Namen und der ersten Zahl. */
const GAP_SEC = 0.18;

/**
 * "Refrain in" ist vor dem Countdown fertig gesprochen, dann folgen "3", "2",
 * "1" auf der Eins der letzten drei Takte. Ist der laufende Teil zu kurz,
 * beginnt der Countdown spaeter oder es bleibt beim Namen; ebenso, wenn ein Takt
 * kuerzer ist als die gesprochene Zahl. Keine Ansage beginnt vor dem Ende der vorigen.
 * startTime: Beginn der Wiedergabe, mit Einzaehler negativ.
 */
export function announcementCues(
  { bars }: Pick<ScoreTimeline, "bars">,
  clips: AnnouncementClips,
  speed: number,
  startTime: number
): AnnouncementCue[] {
  const cues: AnnouncementCue[] = [];
  let from = 0;
  let free = -Infinity; // bis hierhin wird noch gesprochen
  for (let next = 1; next < bars.length; next++) {
    const { section } = bars[next];
    if (section === null) continue;
    const clip = clips.sections.get(section);
    if (clip) {
      const begin = Math.max(free, from === 0 ? Math.min(startTime, bars[0].start) : bars[from].start);
      const fits = (k: number) =>
        (bars[next - k + 1].start - bars[next - k].start) / speed >= clips.numbers[k - 1].duration;
      const room = (count: number) => (bars[next - count].start - begin) / speed;
      // Eine Zahl muss in ihren Takt passen, sonst faellt sie samt den frueheren weg.
      let count = 0;
      while (count < Math.min(3, next - from) && fits(count + 1)) count++;
      while (count > 0 && room(count) < clip.soon.duration + GAP_SEC) count--;
      const buffer = count > 0 ? clip.soon : clip.now;
      const lead = Math.min(room(count), buffer.duration + GAP_SEC);
      const time = bars[next - count].start - lead * speed;
      if (lead > 0) {
        cues.push({ id: `${next}`, time, buffer });
        free = time + buffer.duration * speed;
      }
      for (let k = count; k > 0; k--) {
        cues.push({ id: `${next}-${k}`, time: bars[next - k].start, buffer: clips.numbers[k - 1] });
        free = bars[next - k].start + clips.numbers[k - 1].duration * speed;
      }
    }
    from = next;
  }
  return cues;
}
