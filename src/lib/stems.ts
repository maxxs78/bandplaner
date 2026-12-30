import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { deleteStoredFile } from "@/lib/uploads";

/** Angefangene, nie abgeschlossene Uploads werden nach dieser Zeit entfernt. */
const ABANDONED_AFTER_MS = 24 * 60 * 60 * 1000;

/** Alle gespeicherten Dateien von Spuren, auf die "where" zutrifft (auch unfertiger Saetze). */
export async function stemStorageKeys(where: Prisma.StemWhereInput) {
  const stems = await prisma.stem.findMany({ where, select: { stereoKey: true, monoKey: true } });
  return stems.flatMap((s) => [s.stereoKey, s.monoKey]).filter((key): key is string => key !== null);
}

/**
 * Loescht Spurensaetze samt ihrer Dateien. Die Audiodatei selbst bleibt unberuehrt,
 * ausser sie waere erst mit diesem unfertigen Satz entstanden (publishesFile).
 */
export async function deleteStemSets(where: Prisma.StemSetWhereInput) {
  // Erst die IDs festhalten: So verschwinden genau die Dateien, deren Datensaetze geloescht werden.
  const sets = await prisma.stemSet.findMany({
    where,
    select: { id: true, songId: true, publishesFile: true, songFile: { select: { id: true, storageKey: true } } },
  });
  const ids = sets.map((s) => s.id);
  if (ids.length === 0) return;
  const keys = await stemStorageKeys({ stemSetId: { in: ids } });
  const mixes = sets.filter((s) => s.publishesFile && s.songId === null).map((s) => s.songFile);
  await prisma.$transaction([
    prisma.stemSet.deleteMany({ where: { id: { in: ids } } }),
    prisma.songFile.deleteMany({ where: { id: { in: mixes.map((f) => f.id) } } }),
  ]);
  await Promise.all([...keys, ...mixes.map((f) => f.storageKey)].map(deleteStoredFile));
}

export function deleteAbandonedStemSets(bandId: string) {
  return deleteStemSets({
    songId: null,
    songFile: { song: { bandId } },
    createdAt: { lt: new Date(Date.now() - ABANDONED_AFTER_MS) },
  });
}

/** Belegter Speicher in Bytes. */
export async function stemStorageUsage(where: Prisma.StemWhereInput) {
  const { _sum } = await prisma.stem.aggregate({ where, _sum: { stereoSize: true, monoSize: true } });
  return (_sum.stereoSize ?? 0) + (_sum.monoSize ?? 0);
}
