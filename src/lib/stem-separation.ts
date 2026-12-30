import { STEM_MODELS, type StemModelId } from "@/lib/stem-models";
import type { StemRole } from "@/lib/stem-roles";

/** Das Modell rechnet nur mit dieser Abtastrate. */
export const SEPARATION_SAMPLE_RATE = 44100;
/** Alle Spuren liegen unkomprimiert im Arbeitsspeicher: rund 20 MB je Minute und Spur. */
export const MAX_SEPARATION_MINUTES = 15;

/**
 * So viel leiser als der Song ist eine leere Spur selbst an ihrer lautesten Stelle.
 * An vier Songs gemessen: leere mindestens 40 dB, benutzte hoechstens 11 dB.
 */
const EMPTY_BELOW_DB = 35;
/** Ist der Song selbst fast still, sagt der Vergleich nichts aus. */
const SILENT_SONG_DB = -70;

export type SeparatedTrack = { role: StemRole; buffer: AudioBuffer; empty: boolean };
export type SeparationProgress = { step: "preparing" | "separating"; current: number; total: number };
export type GpuSupport = "insecure" | "unsupported" | { f16: boolean };

type GpuNavigator = Navigator & {
  gpu?: {
    requestAdapter(options: { powerPreference: string }): Promise<{ features: { has(name: string): boolean } } | null>;
  };
};

type WorkerMessage =
  | ({ type: "progress" } & SeparationProgress)
  | { type: "error"; message: string }
  | { type: "done"; stems: Float32Array<ArrayBuffer>[][]; songLevel: number; levels: number[] };

/** Kann dieser Browser hier auf der Grafikkarte rechnen? */
export async function checkGpu(): Promise<GpuSupport> {
  if (!window.isSecureContext) return "insecure";
  const adapter = await (navigator as GpuNavigator).gpu
    ?.requestAdapter({ powerPreference: "high-performance" })
    .catch(() => null);
  return adapter ? { f16: adapter.features.has("shader-f16") } : "unsupported";
}

/** Trennt im Hintergrund; "files" sind die Modelldateien und danach nicht mehr verwendbar. */
export async function separateStems(
  song: AudioBuffer,
  modelId: StemModelId,
  files: ArrayBuffer[],
  signal: AbortSignal,
  onProgress: (progress: SeparationProgress) => void
): Promise<SeparatedTrack[]> {
  const { roles, cut } = STEM_MODELS[modelId];
  const left = song.getChannelData(0).slice();
  const right = song.getChannelData(song.numberOfChannels > 1 ? 1 : 0).slice();
  signal.throwIfAborted();

  const worker = new Worker("/workers/stem-separator.js");
  try {
    const result = await new Promise<Extract<WorkerMessage, { type: "done" }>>((resolve, reject) => {
      signal.addEventListener("abort", () => reject(signal.reason));
      worker.onerror = (event) => {
        event.preventDefault();
        reject(new Error(event.message || "Worker"));
      };
      worker.onmessage = ({ data }: MessageEvent<WorkerMessage>) => {
        if (data.type === "progress") onProgress({ step: data.step, current: data.current, total: data.total });
        else if (data.type === "error") reject(new Error(data.message));
        else resolve(data);
      };
      worker.postMessage({ left, right, files, cut, tracks: roles.length }, [left.buffer, right.buffer, ...files]);
    });
    const quiet = result.levels.map((level) => result.songLevel - level > EMPTY_BELOW_DB);
    const comparable = result.songLevel > SILENT_SONG_DB && !quiet.every(Boolean);
    return roles.map((role, i) => {
      const [l, r] = result.stems[i];
      const buffer = new AudioBuffer({ length: l.length, numberOfChannels: 2, sampleRate: SEPARATION_SAMPLE_RATE });
      buffer.copyToChannel(l, 0);
      buffer.copyToChannel(r, 1);
      return { role, buffer, empty: comparable && quiet[i] };
    });
  } finally {
    worker.terminate();
  }
}
