import { isScoreFile } from "@/lib/score/files";
import type { SongFile } from "@/generated/prisma/client";

/** Dateien, die fuer Metronom und Buehne in Frage kommen; private zaehlen nicht. */
export function stageCandidates<T extends Pick<SongFile, "filename" | "visibility">>(files: T[]) {
  return files.filter((f) => f.visibility === "BAND" && isScoreFile(f.filename));
}

/** Die markierte Notendatei, sonst die neueste. */
export function pickStageFile<T extends Pick<SongFile, "filename" | "visibility" | "forStage" | "createdAt">>(
  files: T[]
): T | null {
  const candidates = stageCandidates(files).sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  return candidates.find((f) => f.forStage) ?? candidates[0] ?? null;
}
