import { prisma } from "@/lib/prisma";
import { buildBandBackupArchive } from "@/lib/band-backup-export";
import { slugifyBandName } from "@/lib/band-backup-shared";
import { deleteStoredFile, deleteUploadedFile } from "@/lib/uploads";
import { backupTimestamp, writeStreamToBackup } from "@/lib/server-backups";

/**
 * Erzeugt ein vollstaendiges Band-Backup (inkl. privater Dateien aller
 * Mitglieder) in der Server-Backup-Ablage. Wird vor dem Loeschen einer Band
 * als Sicherheitsnetz aufgerufen.
 */
export async function storeBandBackup(bandId: string, userId: string) {
  const band = await prisma.band.findUniqueOrThrow({ where: { id: bandId }, select: { name: true } });
  const { stream } = await buildBandBackupArchive(bandId, userId);
  const name = `band-${slugifyBandName(band.name) || "band"}-${backupTimestamp()}.zip`;
  const { size } = await writeStreamToBackup(name, stream);
  return { name, size };
}

/**
 * Loescht eine Band endgueltig: alle Datensaetze per Cascade und zusaetzlich
 * die Dateien auf der Platte (Songdateien, Banddateien, Bandbild, Song-Cover),
 * die sonst verwaist liegen blieben. Dateipfade werden vor dem Loeschen
 * gesammelt, die Dateien erst nach erfolgreichem DB-Loeschen entfernt.
 */
export async function deleteBandCompletely(bandId: string) {
  const [band, songFiles, bandFiles, songs] = await Promise.all([
    prisma.band.findUniqueOrThrow({ where: { id: bandId }, select: { imageUrl: true } }),
    prisma.songFile.findMany({ where: { song: { bandId } }, select: { storageKey: true } }),
    prisma.bandFile.findMany({ where: { bandId }, select: { storageKey: true } }),
    prisma.song.findMany({ where: { bandId }, select: { coverUrl: true } }),
  ]);

  await prisma.band.delete({ where: { id: bandId } });

  await Promise.all([
    ...songFiles.map((f) => deleteStoredFile(f.storageKey)),
    ...bandFiles.map((f) => deleteStoredFile(f.storageKey)),
    ...songs.map((s) => deleteUploadedFile(s.coverUrl)),
    deleteUploadedFile(band.imageUrl),
  ]);
}
