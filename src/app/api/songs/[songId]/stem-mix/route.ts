import { NextResponse } from "next/server";
import { checkStorageQuota } from "@/lib/band-storage";
import { prisma } from "@/lib/prisma";
import { authorizeStemUpload } from "@/lib/stem-access";
import { receiveMp3 } from "@/lib/stem-upload";
import { quotaExceededResponse } from "@/lib/upload-stream";

/**
 * Spuren ohne vorhandene Audiodatei: nimmt den im Browser daraus gemischten Mix
 * als Datei des Songs entgegen. Sie bleibt privat, bis alle Spuren auf dem Server
 * liegen (siehe finishStemUploadAction).
 */
export async function POST(request: Request, { params }: { params: Promise<{ songId: string }> }) {
  const { songId } = await params;
  const access = await authorizeStemUpload(songId);
  if (access instanceof NextResponse) return access;
  const { song, userId } = access;

  return receiveMp3(request, "song-files", async (storageKey, size) => {
    const exceeded = await checkStorageQuota(song.bandId, size);
    if (exceeded) return quotaExceededResponse(exceeded);
    const file = await prisma.songFile.create({
      data: {
        filename: `${song.title.replace(/[\\/:*?"<>|\u0000-\u001f]/g, "-").trim()} (Mix).mp3`,
        storageKey,
        mimeType: "audio/mpeg",
        size,
        visibility: "PRIVATE",
        songId,
        uploadedById: userId,
      },
    });
    return NextResponse.json({ fileId: file.id });
  });
}
