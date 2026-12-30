import { readFile } from "fs/promises";
import { prisma } from "@/lib/prisma";
import { hasEmbeddedAudio } from "@/lib/score/validate";
import { resolveStoredFilePath } from "@/lib/uploads";

/**
 * IDs der Dateien, in denen eine Originalaufnahme steckt. Das Ergebnis wird je
 * Datei einmal ermittelt und gespeichert - so gilt es auch fuer Dateien, die vor
 * dieser Funktion oder ueber ein Backup hinzukamen. Nur Guitar Pro 7/8 (.gp)
 * kann Aufnahmen enthalten.
 */
export async function filesWithEmbeddedAudio(
  files: { id: string; filename: string; storageKey: string; hasAudio: boolean | null }[]
): Promise<Set<string>> {
  const found = new Set<string>();
  for (const file of files) {
    if (!file.filename.toLowerCase().endsWith(".gp")) continue;
    let hasAudio = file.hasAudio;
    if (hasAudio === null) {
      try {
        hasAudio = await hasEmbeddedAudio(await readFile(resolveStoredFilePath(file.storageKey)));
      } catch {
        continue; // Datei nicht lesbar - beim naechsten Aufruf erneut versuchen.
      }
      await prisma.songFile.updateMany({ where: { id: file.id }, data: { hasAudio } });
    }
    if (hasAudio) found.add(file.id);
  }
  return found;
}
