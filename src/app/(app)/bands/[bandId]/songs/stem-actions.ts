"use server";

import { revalidatePath } from "next/cache";
import { getTranslations } from "next-intl/server";
import { requireMembership } from "@/lib/access";
import { canManageStems } from "@/lib/band-permissions";
import { checkStorageQuota } from "@/lib/band-storage";
import { getEnabledFeatures } from "@/lib/features";
import { isPlayableAudio } from "@/lib/media";
import { prisma } from "@/lib/prisma";
import { canSeeSongFile } from "@/lib/song-file-access";
import { getBandStemModels } from "@/lib/stem-model-access";
import { toStemModelId } from "@/lib/stem-models";
import { MAX_STEMS, MAX_STEM_NAME_LENGTH, toStemRole } from "@/lib/stem-roles";
import { deleteStoredFile } from "@/lib/uploads";
import { deleteAbandonedStemSets, deleteStemSets, stemStorageUsage } from "@/lib/stems";

/** Laengere Aufnahmen passen ohnehin nicht in den Arbeitsspeicher des Browsers. */
const MAX_DURATION_SEC = 60 * 60;

type Result = { error: string } | undefined;

/** Mitgliedschaft, wenn die Person in dieser Band Spuren verwalten darf, sonst null. */
async function requireStemManager(bandId: string) {
  const { user, membership, perms } = await requireMembership(bandId);
  if (!getEnabledFeatures(membership.band).stems || !canManageStems(perms)) return null;
  return { user, membership };
}

function revalidateSong(bandId: string, songId: string) {
  revalidatePath(`/bands/${bandId}/songs`);
  revalidatePath(`/bands/${bandId}/songs/${songId}`);
  revalidatePath(`/bands/${bandId}/files`);
}

/**
 * Beginnt einen Upload: legt einen noch unsichtbaren Spurensatz an. Die Dateien
 * folgen einzeln an /api/stems/[stemId], danach finishStemUploadAction.
 */
export async function beginStemUploadAction(
  bandId: string,
  fileId: string,
  input: {
    durationSec: number;
    totalBytes: number;
    stems: { role: string; name: string }[];
    /** Modell, falls im Browser getrennt wurde; sonst sind es hochgeladene Spuren. */
    model?: string;
    /** Die Datei ist der eben hochgeladene Mix dieser Spuren (/api/songs/[songId]/stem-mix). */
    publishesFile: boolean;
  }
): Promise<{ error: string } | { setId: string; stemIds: string[] }> {
  const manager = await requireStemManager(bandId);
  const t = await getTranslations("stems.errors");
  if (!manager) return { error: t("noPermission") };

  const file = await prisma.songFile.findFirst({ where: { id: fileId, song: { bandId } } });
  if (!file || !canSeeSongFile(manager.membership, file) || !isPlayableAudio(file.filename, file.mimeType)) {
    return { error: t("fileNotFound") };
  }
  const publishesFile = input.publishesFile === true && file.uploadedById === manager.user.id;
  if (file.visibility !== "BAND" && !publishesFile) return { error: t("privateFile") };

  const stems = input.stems.map((s) => ({
    role: toStemRole(s.role),
    name: String(s.name).trim().slice(0, MAX_STEM_NAME_LENGTH) || null,
  }));
  const validDuration = input.durationSec > 0 && input.durationSec <= MAX_DURATION_SEC;
  if (!validDuration || stems.length === 0 || stems.length > MAX_STEMS || !(input.totalBytes > 0)) {
    return { error: t("invalid") };
  }

  const model = toStemModelId(input.model);
  if (model && !(await getBandStemModels(manager.membership.band)).includes(model)) {
    return { error: t("modelDisabled") };
  }
  await deleteAbandonedStemSets(bandId);
  // Ein abgebrochener eigener Versuch an derselben Datei wird nicht mehr gebraucht.
  await deleteStemSets({ songId: null, songFileId: fileId, createdById: manager.user.id });

  const quotaError = await stemQuotaError(bandId, file.songId, input.totalBytes);
  if (quotaError) return { error: quotaError };

  const set = await prisma.stemSet.create({
    data: {
      durationSec: input.durationSec,
      origin: model ? "SEPARATION" : "UPLOAD",
      model,
      songFileId: fileId,
      publishesFile: publishesFile && file.visibility === "PRIVATE",
      createdById: manager.user.id,
      stems: { create: stems.map(({ role, name }, order) => ({ role: role ?? "other", name, order })) },
    },
    include: { stems: { orderBy: { order: "asc" }, select: { id: true } } },
  });
  return { setId: set.id, stemIds: set.stems.map((s) => s.id) };
}

/** Der bisherige Spurensatz zaehlt nicht mit: Ihn ersetzt der neue am Ende. */
async function stemQuotaError(bandId: string, songId: string, bytes: number) {
  const replaced = await stemStorageUsage({ stemSet: { songId } });
  const exceeded = await checkStorageQuota(bandId, bytes - replaced);
  return exceeded && (await getTranslations("bandFiles.actions"))("quotaExceeded", exceeded);
}

/** Schaltet den vollstaendig hochgeladenen Satz frei und loescht den bisherigen des Songs. */
export async function finishStemUploadAction(bandId: string, setId: string): Promise<Result> {
  const manager = await requireStemManager(bandId);
  const t = await getTranslations("stems.errors");
  if (!manager) return { error: t("noPermission") };

  const set = await prisma.stemSet.findFirst({
    where: { id: setId, songId: null, createdById: manager.user.id, songFile: { song: { bandId } } },
    include: { stems: true, songFile: true },
  });
  if (!set) return { error: t("fileNotFound") };
  if (set.stems.some((s) => !s.stereoKey || !s.monoKey)) return { error: t("incomplete") };
  if (set.songFile.visibility !== "BAND" && !set.publishesFile) return { error: t("privateFile") };

  const { songId } = set.songFile;
  const quotaError = await stemQuotaError(bandId, songId, 0);
  if (quotaError) return { error: quotaError };

  // In einem Schritt tauschen: Der Song hat immer entweder den alten oder den neuen Satz.
  const previous = await prisma.stemSet.findUnique({ where: { songId }, select: { id: true } });
  await prisma.$transaction([
    prisma.stemSet.updateMany({ where: { songId }, data: { songId: null } }),
    prisma.stemSet.update({ where: { id: setId }, data: { songId, publishesFile: false } }),
    ...(set.publishesFile
      ? [prisma.songFile.update({ where: { id: set.songFileId }, data: { visibility: "BAND" as const } })]
      : []),
  ]);
  if (previous) await deleteStemSets({ id: previous.id, songId: null });

  revalidateSong(bandId, songId);
  return undefined;
}

/** Verwirft einen angefangenen Upload. */
export async function cancelStemUploadAction(bandId: string, setId: string) {
  const { user } = await requireMembership(bandId);
  await deleteStemSets({ id: setId, songId: null, createdById: user.id, songFile: { song: { bandId } } });
}

/** Entfernt den eigenen Mix, wenn der Upload noch vor den Spuren scheitert. */
export async function discardStemMixAction(bandId: string, fileId: string) {
  const { user } = await requireMembership(bandId);
  const file = await prisma.songFile.findFirst({
    where: { id: fileId, song: { bandId }, uploadedById: user.id, visibility: "PRIVATE", stemSets: { none: {} } },
  });
  if (!file) return;
  await prisma.songFile.delete({ where: { id: file.id } });
  await deleteStoredFile(file.storageKey);
}

/** Loescht nur die Spuren, nie die Audiodatei. */
export async function deleteStemsAction(bandId: string, fileId: string) {
  const manager = await requireStemManager(bandId);
  if (!manager) return;
  const file = await prisma.songFile.findFirst({ where: { id: fileId, song: { bandId } } });
  if (!file || !canSeeSongFile(manager.membership, file)) return;
  await deleteStemSets({ songFileId: fileId, songId: { not: null } });
  revalidateSong(bandId, file.songId);
}
