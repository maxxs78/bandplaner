import { prisma } from "@/lib/prisma";
import { getServerSettings } from "@/lib/server-settings";
import { stemStorageUsage } from "@/lib/stems";

const BYTES_PER_MB = 1024 * 1024;

/** Speicherplatz, der jeder Band zusteht (Server-Administration -> Einstellungen & Konten). */
export async function bandStorageQuotaBytes() {
  const { bandStorageQuotaGb } = await getServerSettings();
  return bandStorageQuotaGb * 1024 * BYTES_PER_MB;
}

/** Belegter Speicher einer Band (Band- und Songdateien samt getrennter Spuren). */
export async function bandFileStorageUsage(bandId: string) {
  const [bandFiles, songFiles, stems] = await Promise.all([
    prisma.bandFile.aggregate({ where: { bandId }, _sum: { size: true } }),
    prisma.songFile.aggregate({ where: { song: { bandId } }, _sum: { size: true } }),
    stemStorageUsage({ stemSet: { songFile: { song: { bandId } } } }),
  ]);
  return (bandFiles._sum.size ?? 0) + (songFiles._sum.size ?? 0) + stems;
}

/**
 * Prueft, ob eine weitere Datei noch in das Kontingent der Band passt. Gibt bei
 * Ueberschreitung die Werte (in MB) fuer die Fehlermeldung zurueck, sonst null.
 */
export async function checkStorageQuota(bandId: string, additionalBytes: number) {
  const [used, quota] = await Promise.all([bandFileStorageUsage(bandId), bandStorageQuotaBytes()]);
  if (used + additionalBytes <= quota) return null;
  return { used: Math.round(used / BYTES_PER_MB), quota: Math.round(quota / BYTES_PER_MB) };
}
