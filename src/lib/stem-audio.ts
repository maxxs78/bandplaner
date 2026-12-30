import type { PcmAudio } from "@/lib/mp3-encoder";

/** Gespeicherte Spuren: Bitraten in kbit/s. */
export const STEM_BITRATES = { stereo: 192, mono: 96 } as const;
/** Fertige Mixe zum Herunterladen. */
export const MIX_BITRATES = { stereo: 256, mono: 128 } as const;

export type StemVariant = keyof typeof STEM_BITRATES;
export type TrackMix = { volume: number; mute: boolean; solo: boolean };

/** Hoerbare Lautstaerke je Spur: Solo geht vor Stumm. */
export function audibleLevels(mix: TrackMix[]) {
  const anySolo = mix.some((m) => m.solo);
  return mix.map((m) => ((anySolo ? m.solo : !m.mute) ? m.volume : 0));
}

const PROBE_URL = "/workers/mp3-lead-probe.mp3";
/** Stelle des Impulses in der Probedatei. */
const PROBE_IMPULSE_SEC = 0.1;
/** Ueblicher Vorlauf (1105 Samples), falls die Messung nicht gelingt. */
const DEFAULT_LEAD_SEC = 1105 / 44100;

/**
 * MP3-Dateien beginnen mit einem Hauch Stille; wie viel davon uebrig bleibt,
 * haengt vom Browser ab. Gemessen wird deshalb an einer kleinen Datei aus
 * demselben Encoder, in der die Stelle des Impulses bekannt ist.
 */
export async function measureMp3Lead(context: BaseAudioContext) {
  try {
    const response = await fetch(PROBE_URL);
    if (!response.ok) return DEFAULT_LEAD_SEC;
    const buffer = await context.decodeAudioData(await response.arrayBuffer());
    const data = buffer.getChannelData(0);
    let loudest = 0;
    for (let i = 1; i < data.length; i++) if (Math.abs(data[i]) > Math.abs(data[loudest])) loudest = i;
    const lead = loudest / buffer.sampleRate - PROBE_IMPULSE_SEC;
    return lead >= -0.001 && lead < 0.1 ? Math.max(0, lead) : DEFAULT_LEAD_SEC;
  } catch {
    return DEFAULT_LEAD_SEC;
  }
}

const BYTES_PER_MB = 1024 * 1024;

/**
 * Fassung, die in den Arbeitsspeicher des Geraets passt: entpackt braucht jede
 * Spur 4 Byte je Sample und Kanal. null = auch Mono ist zu gross.
 */
export function stemVariantFor(count: number, durationSec: number, sampleRate: number): StemVariant | null {
  const mono = (count * durationSec * sampleRate * 4) / BYTES_PER_MB;
  const touch = matchMedia("(pointer: coarse)").matches && !matchMedia("(any-pointer: fine)").matches;
  // deviceMemory (in GB, hoechstens 8) kennt nur Chrome; auf dem iPhone fehlt die Angabe.
  const memoryGb = (navigator as { deviceMemory?: number }).deviceMemory;
  let budget = touch ? 300 : 1500;
  if (memoryGb && (touch || memoryGb < 8)) budget = memoryGb * 80;
  if (mono * 2 <= budget) return "stereo";
  return mono <= budget ? "mono" : null;
}

/** Mischt Spuren zu ein oder zwei Kanaelen; "lead" ist der Vorlauf am Anfang jeder Spur. */
export function mixTracks(
  buffers: AudioBuffer[],
  levels: number[],
  { lead, durationSec, mono }: { lead: number; durationSec: number; mono: boolean }
): PcmAudio {
  const { sampleRate } = buffers[0];
  const start = Math.round(lead * sampleRate);
  const length = Math.round(durationSec * sampleRate);
  const channels = Array.from({ length: mono ? 1 : 2 }, () => new Float32Array(length));

  buffers.forEach((buffer, track) => {
    if (!levels[track]) return;
    const inputs = Array.from({ length: buffer.numberOfChannels }, (_, c) => buffer.getChannelData(c));
    channels.forEach((out, side) => {
      const sources = mono ? inputs : [inputs[Math.min(side, inputs.length - 1)]];
      const level = levels[track] / sources.length;
      for (const source of sources) {
        const end = Math.min(length, source.length - start);
        for (let i = 0; i < end; i++) out[i] += source[start + i] * level;
      }
    });
  });
  return { channels, sampleRate };
}

/** Faktor, der ein Uebersteuern verhindert; sonst 1. */
export function headroomGain({ channels }: PcmAudio) {
  let peak = 0;
  for (const channel of channels) for (const value of channel) peak = Math.max(peak, Math.abs(value));
  return peak > 0.999 ? 0.999 / peak : 1;
}

export function toAudioBuffer(context: BaseAudioContext, { channels, sampleRate }: PcmAudio) {
  const buffer = context.createBuffer(channels.length, channels[0].length, sampleRate);
  channels.forEach((channel, c) => buffer.getChannelData(c).set(channel));
  return buffer;
}

/** WAV mit 16 Bit. */
export function encodeWav({ channels, sampleRate }: PcmAudio, gain = 1) {
  const count = channels.length;
  const length = channels[0].length;
  const bytes = length * count * 2;
  const header = new DataView(new ArrayBuffer(44));
  const text = (at: number, value: string) =>
    [...value].forEach((c, i) => header.setUint8(at + i, c.charCodeAt(0)));
  text(0, "RIFF");
  header.setUint32(4, 36 + bytes, true);
  text(8, "WAVEfmt ");
  header.setUint32(16, 16, true);
  header.setUint16(20, 1, true);
  header.setUint16(22, count, true);
  header.setUint32(24, sampleRate, true);
  header.setUint32(28, sampleRate * count * 2, true);
  header.setUint16(32, count * 2, true);
  header.setUint16(34, 16, true);
  text(36, "data");
  header.setUint32(40, bytes, true);
  const data = new Int16Array(length * count);
  channels.forEach((channel, c) => {
    for (let i = 0; i < length; i++) {
      data[i * count + c] = Math.round(Math.max(-1, Math.min(1, channel[i] * gain)) * 32767);
    }
  });
  return new Blob([header.buffer as ArrayBuffer, data], { type: "audio/wav" });
}
