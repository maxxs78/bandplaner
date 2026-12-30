import { readEntry, writeEntry } from "@/lib/speech/store";
import { VOICES, type VoiceId, type VoiceLanguage } from "@/lib/speech/voices";
import type { AnnouncementClips } from "@/lib/score/announcement-cues";

/** Etwas langsamer als normal, sonst sind kurze Namen wie "Verse" kaum zu verstehen. */
const PACE = 1.25;
const NUMBERS: Record<VoiceLanguage, string[]> = {
  de: ["eins.", "zwei.", "drei."],
  en: ["one.", "two.", "three."],
};
/** Die deutsche Stimme liest englische Bezeichnungen falsch vor ("Verse" klingt wie "Ferse"). */
const GERMAN: [RegExp, string][] = [
  [/\bpre[- ]?chorus\b/gi, "Vor-Refrain"],
  [/\bchorus\b/gi, "Refrain"],
  // Sonst spricht sie es franzoesisch und kaum verstaendlich.
  [/\brefrain\b/gi, "Refräng"],
  [/\bverse\b/gi, "Strophe"],
  [/\binterlude\b/gi, "Zwischenspiel"],
  [/\bbridge\b/gi, "Bridsch"],
  [/\bpart\b/gi, "Teil"],
  [/\bending\b/gi, "Schluss"],
];
const MAX_NAME_LENGTH = 60;

/** So wird der Name eines Songteils gesprochen; null, wenn nichts Sprechbares darin steht. */
export function spokenName(section: string, language: VoiceLanguage): string | null {
  const text = section
    .replace(/\bPt\.?\s*/i, "Part ")
    .replace(/[/_|]+/g, ", ")
    .trim()
    .slice(0, MAX_NAME_LENGTH);
  if (!/[\p{L}\p{N}]/u.test(text)) return null;
  return language === "de" ? GERMAN.reduce((result, [from, to]) => result.replace(from, to), text) : text;
}

const soonText = (name: string) => `${name} in`;
const nowText = (name: string) => `${name}.`;

/** Alles, was fuer diese Songteile gesprochen werden muss, jedes nur einmal. */
export function announcementTexts(sections: string[], voice: VoiceId) {
  const { language } = VOICES[voice];
  const names = sections.flatMap((s) => spokenName(s, language) ?? []);
  return [...new Set([...NUMBERS[language], ...names.flatMap((n) => [soonText(n), nowText(n)])])];
}

export type Clip = { samples: Float32Array<ArrayBuffer>; rate: number };

const clipKey = (voice: VoiceId, text: string) => `clip|3|${voice}|${PACE}|${text}`;

export const readClip = (voice: VoiceId, text: string) => readEntry<Clip>(clipKey(voice, text));

/** Ordnet die gesprochenen Texte den Songteilen zu; null, solange die Zahlen fehlen. */
export function buildClips(sections: string[], voice: VoiceId, clips: Map<string, Clip>): AnnouncementClips | null {
  const { language } = VOICES[voice];
  const buffers = new Map(
    [...clips].map(([text, { samples, rate }]) => {
      const buffer = new AudioBuffer({ length: samples.length, numberOfChannels: 1, sampleRate: rate });
      buffer.copyToChannel(samples, 0);
      return [text, buffer];
    })
  );
  const numbers = NUMBERS[language].flatMap((text) => buffers.get(text) ?? []);
  if (numbers.length < 3) return null;
  const named: AnnouncementClips["sections"] = new Map();
  for (const section of sections) {
    const name = spokenName(section, language);
    const soon = name && buffers.get(soonText(name));
    const now = name && buffers.get(nowText(name));
    if (soon && now) named.set(section, { soon, now });
  }
  return { numbers, sections: named };
}

/** Spricht Texte im Hintergrund ein und merkt sie sich; "model" ist danach nicht mehr verwendbar. */
export async function speakTexts(
  texts: string[],
  voice: VoiceId,
  files: { model: ArrayBuffer; config: ArrayBuffer },
  signal: AbortSignal,
  onSpoken: (count: number) => void
): Promise<Map<string, Clip>> {
  signal.throwIfAborted();
  const worker = new Worker("/workers/speech.js");
  const ask = (message: object, transfer: Transferable[] = []) =>
    new Promise<{ error?: string } & Partial<Clip>>((resolve, reject) => {
      signal.addEventListener("abort", () => reject(signal.reason), { once: true });
      worker.onerror = (event) => {
        event.preventDefault();
        reject(new Error(event.message || "Worker"));
      };
      worker.onmessage = ({ data }) => resolve(data);
      worker.postMessage(message, transfer);
    });
  const spoken = new Map<string, Clip>();
  try {
    const config = JSON.parse(new TextDecoder().decode(files.config));
    const { error } = await ask({ model: files.model, config }, [files.model]);
    if (error) throw new Error(error);
    for (const [i, text] of texts.entries()) {
      const { samples, rate, error } = await ask({ text, pace: PACE });
      const clip = samples && rate ? trim(samples, rate) : null;
      if (clip) {
        spoken.set(text, clip);
        await writeEntry(clipKey(voice, text), clip);
      } else console.warn("[speech]", text, error);
      onSpoken(i + 1);
    }
    return spoken;
  } finally {
    worker.terminate();
  }
}

/** Stille vorn und hinten entfernen und alle Ansagen gleich laut machen. */
function trim(samples: Float32Array<ArrayBuffer>, rate: number): Clip | null {
  let peak = 0;
  for (const x of samples) peak = Math.max(peak, Math.abs(x));
  if (!(peak > 0)) return null;
  const quiet = peak * 0.015;
  let from = 0;
  let to = samples.length - 1;
  while (Math.abs(samples[from]) < quiet) from++;
  while (Math.abs(samples[to]) < quiet) to--;
  const fade = Math.round(rate * 0.004);
  const part = samples.slice(Math.max(0, from - fade), Math.min(samples.length, to + fade * 5));
  for (let i = 0; i < part.length; i++) part[i] *= (0.95 / peak) * Math.min(1, i / fade, (part.length - i) / (fade * 4));
  return { samples: part, rate };
}
