import { NextResponse } from "next/server";
import { getTranslations } from "next-intl/server";
import { revalidatePath } from "next/cache";
import { canManageContent, requireMembership } from "@/lib/access";
import { checkStorageQuota } from "@/lib/band-storage";
import { isPlayableVideo, MAX_SONG_VIDEO_BYTES } from "@/lib/media";
import { prisma } from "@/lib/prisma";
import { quotaExceededResponse, receiveUpload } from "@/lib/upload-stream";

const isMp4 = (head: Buffer) => head.toString("latin1", 4, 8) === "ftyp";
const isWebm = (head: Buffer) => head.readUInt32BE(0) === 0x1a45dfa3;

/**
 * Video zu einem Song. Eigene Adresse statt Server Action, weil diese auf 30 MB
 * begrenzt sind. Dateiname (URL-kodiert) und Sichtbarkeit stehen in Kopfzeilen.
 */
export async function POST(request: Request, { params }: { params: Promise<{ songId: string }> }) {
  const { songId } = await params;
  const t = await getTranslations("songs.actions");
  const song = await prisma.song.findUnique({ where: { id: songId }, select: { bandId: true } });
  if (!song) return NextResponse.json({ error: t("songNotFound") }, { status: 404 });

  const { user, membership, can } = await requireMembership(song.bandId);
  const visibility = request.headers.get("x-visibility") === "PRIVATE" ? "PRIVATE" : "BAND";
  // Gleiche Regeln wie uploadSongFileAction.
  const canEdit = can("songs", "EDIT");
  if (!canEdit && (visibility === "BAND" || !canManageContent(membership.role))) {
    return NextResponse.json({ error: t("noPermission") }, { status: 403 });
  }

  let filename = "";
  try {
    filename = decodeURIComponent(request.headers.get("x-filename") ?? "").trim().slice(0, 200);
  } catch {
    // Unlesbar kodiert: wird unten abgelehnt.
  }
  if (!isPlayableVideo(filename)) return NextResponse.json({ error: t("videoInvalid") }, { status: 400 });

  const announced = Number(request.headers.get("content-length")) || 0;
  if (announced > MAX_SONG_VIDEO_BYTES) return NextResponse.json({ error: t("videoTooLarge") }, { status: 413 });
  const exceeded = await checkStorageQuota(song.bandId, announced);
  if (exceeded) return quotaExceededResponse(exceeded);

  const webm = filename.toLowerCase().endsWith(".webm");
  return receiveUpload(
    request,
    {
      subdir: "song-files",
      extension: webm ? "webm" : "mp4",
      maxBytes: MAX_SONG_VIDEO_BYTES,
      headBytes: 8,
      isValidStart: webm ? isWebm : isMp4,
      messages: { invalid: t("videoInvalid"), tooLarge: t("videoTooLarge"), failed: t("videoFailed") },
    },
    async (storageKey, size) => {
      const tooMuch = await checkStorageQuota(song.bandId, size);
      if (tooMuch) return quotaExceededResponse(tooMuch);
      await prisma.songFile.create({
        data: {
          songId,
          uploadedById: user.id,
          filename,
          storageKey,
          mimeType: webm ? "video/webm" : "video/mp4",
          size,
          visibility,
        },
      });
      revalidatePath(`/bands/${song.bandId}/songs/${songId}`);
      revalidatePath(`/bands/${song.bandId}/files`);
      return NextResponse.json({ ok: true });
    }
  );
}
