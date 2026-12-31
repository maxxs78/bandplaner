import { canSeeSongFile } from "@/lib/song-file-access";
import { isPlayableAudio, isPlayableVideo } from "@/lib/media";
import { toBarGrid, toSyncPoints, type BarGrid, type SyncPoints } from "@/lib/score/sync";
import type { Membership, ScoreSync, SongFile } from "@/generated/prisma/client";

/** Audio- und Videodateien lassen sich mit Noten synchronisieren. */
export function isRecording(file: Pick<SongFile, "filename" | "mimeType">) {
  return isPlayableVideo(file.filename) || isPlayableAudio(file.filename, file.mimeType);
}

/** Sync-Punkte aendern: mit "Songs bearbeiten", an der eigenen privaten Aufnahme auch ohne. */
export function canSyncRecording(
  file: Pick<SongFile, "visibility" | "uploadedById">,
  { userId, canEditSong }: { userId: string; canEditSong: boolean }
) {
  return canEditSong || (file.visibility === "PRIVATE" && file.uploadedById === userId);
}

/** Einen Abgleich sieht nur, wer beide Dateien sehen darf. */
export function visibleSync<T extends { scoreFile: Pick<SongFile, "visibility" | "uploadedById"> }>(
  membership: Pick<Membership, "role" | "userId">,
  file: Pick<SongFile, "visibility" | "uploadedById"> & { sync: T | null }
): T | null {
  return file.sync && canSeeSongFile(membership, file) && canSeeSongFile(membership, file.sync.scoreFile)
    ? file.sync
    : null;
}

/** Womit diese Datei synchronisiert ist, soweit fuer die Person sichtbar: eine Aufnahme mit ihren Noten, Noten mit ihren Aufnahmen. */
export function syncPartners(
  membership: Pick<Membership, "role" | "userId">,
  file: Pick<SongFile, "id" | "visibility" | "uploadedById"> & {
    sync: { scoreFile: Pick<SongFile, "id" | "filename" | "visibility" | "uploadedById"> } | null;
    syncedRecordings: { recording: Pick<SongFile, "id" | "filename" | "visibility" | "uploadedById"> }[];
  }
): { names: string[]; scoreFileId: string; recordingId: string } | null {
  const score = visibleSync(membership, file)?.scoreFile;
  if (score) return { names: [score.filename], scoreFileId: score.id, recordingId: file.id };
  const recordings = file.syncedRecordings.map((s) => s.recording).filter((r) => canSeeSongFile(membership, r));
  if (recordings.length === 0) return null;
  return { names: recordings.map((r) => r.filename), scoreFileId: file.id, recordingId: recordings[0].id };
}

/** Namen der Aufnahmen, die beim Loeschen dieser Notendatei ihre Sync-Punkte verlieren. */
export function syncedRecordingNames(
  membership: Pick<Membership, "role" | "userId">,
  syncs: { recording: Pick<SongFile, "filename" | "visibility" | "uploadedById"> }[],
  /** Sammelbegriff fuer private Aufnahmen anderer. */
  hiddenLabel: string
) {
  const visible = syncs.filter((s) => canSeeSongFile(membership, s.recording)).map((s) => s.recording.filename);
  return visible.length < syncs.length ? [...visible, hiddenLabel] : visible;
}

function parse(json: string): unknown {
  try {
    return JSON.parse(json);
  } catch {
    return null;
  }
}

export function readSyncPoints(sync: Pick<ScoreSync, "anchors" | "steady">): SyncPoints | null {
  return toSyncPoints(parse(sync.anchors), sync.steady);
}

export function readBarGrid(sync: Pick<ScoreSync, "grid">): BarGrid | null {
  return toBarGrid(parse(sync.grid));
}
