import {
  beginStemUploadAction,
  cancelStemUploadAction,
  finishStemUploadAction,
} from "@/app/(app)/bands/[bandId]/songs/stem-actions";
import type { createMp3Encoder } from "@/lib/mp3-encoder";
import { STEM_BITRATES } from "@/lib/stem-audio";
import type { StemModelId } from "@/lib/stem-models";
import type { StemRole } from "@/lib/stem-roles";

/** Fehler mit bereits uebersetztem Text; ohne Text gilt die allgemeine Meldung. */
export class StemUploadError extends Error {}

/** Wirft den Fehlertext des Servers, falls die Anfrage abgelehnt wurde. */
export async function assertUploaded(response: Response) {
  if (response.ok) return;
  const data = (await response.json().catch(() => null)) as { error?: string } | null;
  throw new StemUploadError(data?.error);
}

/**
 * Wandelt Spuren in MP3 um, laedt sie einzeln hoch und schaltet den Satz frei.
 * Scheitert etwas oder wird abgebrochen, bleibt auf dem Server nichts zurueck.
 */
export async function uploadStemSet({
  bandId,
  fileId,
  durationSec,
  stems,
  model,
  publishesFile = false,
  encoder,
  signal,
  onProgress,
}: {
  bandId: string;
  fileId: string;
  durationSec: number;
  stems: { role: StemRole; name: string; load: () => AudioBuffer | Promise<AudioBuffer> }[];
  /** Modell, mit dem im Browser getrennt wurde. */
  model?: StemModelId;
  publishesFile?: boolean;
  encoder: ReturnType<typeof createMp3Encoder>;
  signal: AbortSignal;
  onProgress: (progress: { step: "converting" | "uploading"; current: number; total: number }) => void;
}) {
  const begun = await beginStemUploadAction(bandId, fileId, {
    durationSec,
    totalBytes: Math.ceil(stems.length * durationSec * (STEM_BITRATES.stereo + STEM_BITRATES.mono) * 125),
    stems: stems.map(({ role, name }) => ({ role, name })),
    model,
    publishesFile,
  });
  if ("error" in begun) throw new StemUploadError(begun.error);

  try {
    for (const [i, stem] of stems.entries()) {
      const at = { current: i + 1, total: stems.length };
      signal.throwIfAborted();
      onProgress({ step: "converting", ...at });
      const buffer = await stem.load();
      const { sampleRate } = buffer;
      // Alle Spuren gleich lang, sonst liefen sie in einer Schleife auseinander.
      const length = Math.ceil(durationSec * sampleRate);
      const left = buffer.getChannelData(0);
      const right = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : left;
      const mono = right === left ? left : left.map((value, s) => (value + right[s]) / 2);
      const files = {
        stereo: await encoder.encode({ channels: [left, right], sampleRate }, STEM_BITRATES.stereo, { length }),
        mono: await encoder.encode({ channels: [mono], sampleRate }, STEM_BITRATES.mono, { length }),
      };
      signal.throwIfAborted();
      onProgress({ step: "uploading", ...at });
      for (const [variant, body] of Object.entries(files)) {
        await assertUploaded(
          await fetch(`/api/stems/${begun.stemIds[i]}?variant=${variant}`, { method: "PUT", body, signal })
        );
      }
    }
    signal.throwIfAborted();
    const finished = await finishStemUploadAction(bandId, begun.setId);
    if (finished?.error) throw new StemUploadError(finished.error);
  } catch (error) {
    await cancelStemUploadAction(bandId, begun.setId).catch(() => {});
    throw error;
  }
}
