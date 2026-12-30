"use server";

import { revalidatePath } from "next/cache";
import { getTranslations } from "next-intl/server";
import { requireMembership } from "@/lib/access";
import { getEnabledFeatures } from "@/lib/features";
import { prisma } from "@/lib/prisma";
import { isScoreFile } from "@/lib/score/files";
import { toBarGrid, toSyncPoints, type BarGrid, type SyncPoints } from "@/lib/score/sync";
import { canSyncRecording, isRecording } from "@/lib/score/sync-access";
import { canSeeSongFile } from "@/lib/song-file-access";

type Result = { error: string } | undefined;

/** Die Aufnahme, wenn die Person ihre Sync-Punkte aendern darf, sonst null. */
async function requireSyncableRecording(bandId: string, recordingId: string) {
  const { user, membership, can } = await requireMembership(bandId);
  if (!getEnabledFeatures(membership.band).mediaPlayer) return null;
  const file = await prisma.songFile.findFirst({ where: { id: recordingId, song: { bandId } } });
  if (!file || !isRecording(file) || !canSeeSongFile(membership, file)) return null;
  if (!canSyncRecording(file, { userId: user.id, canEditSong: can("songs", "EDIT") })) return null;
  return { file, user, membership };
}

function revalidateSong(bandId: string, songId: string) {
  revalidatePath(`/bands/${bandId}/songs/${songId}`);
  revalidatePath(`/bands/${bandId}/files`);
}

/** Speichert die Sync-Punkte einer Aufnahme; vorhandene werden ersetzt, auch die zu einer anderen Notendatei. */
export async function saveScoreSyncAction(
  bandId: string,
  scoreFileId: string,
  recordingId: string,
  input: SyncPoints & { grid: BarGrid }
): Promise<Result> {
  const t = await getTranslations("score.sync.errors");
  const access = await requireSyncableRecording(bandId, recordingId);
  if (!access) return { error: t("noPermission") };
  const { file, user, membership } = access;

  const scoreFile = await prisma.songFile.findFirst({ where: { id: scoreFileId, songId: file.songId } });
  if (!scoreFile || !isScoreFile(scoreFile.filename) || !canSeeSongFile(membership, scoreFile)) {
    return { error: t("scoreNotFound") };
  }
  const points = toSyncPoints(input.anchors, input.steady);
  const grid = toBarGrid(input.grid);
  if (!points || !grid || points.anchors[points.anchors.length - 1][0] > grid.bars.length) {
    return { error: t("invalid") };
  }

  const data = {
    scoreFileId,
    anchors: JSON.stringify(points.anchors),
    steady: points.steady,
    grid: JSON.stringify(grid),
    updatedById: user.id,
  };
  await prisma.scoreSync.upsert({ where: { recordingId }, create: { recordingId, ...data }, update: data });
  revalidateSong(bandId, file.songId);
}

/** Entfernt nur die Sync-Punkte; Aufnahme und Noten bleiben. */
export async function deleteScoreSyncAction(bandId: string, recordingId: string): Promise<Result> {
  const access = await requireSyncableRecording(bandId, recordingId);
  if (!access) {
    const t = await getTranslations("score.sync.errors");
    return { error: t("noPermission") };
  }
  await prisma.scoreSync.deleteMany({ where: { recordingId } });
  revalidateSong(bandId, access.file.songId);
}
