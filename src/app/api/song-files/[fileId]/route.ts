import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { isGuestAccessExpired } from "@/lib/access";
import { storedFileResponse } from "@/lib/file-response";
import { canSeeSongFile } from "@/lib/song-file-access";

/** Liefert eine Song-Datei aus. */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ fileId: string }> }
) {
  const { fileId } = await params;
  const session = await auth();
  if (!session?.user) {
    return new NextResponse("Unauthorized", { status: 401 });
  }

  const songFile = await prisma.songFile.findUnique({
    where: { id: fileId },
    include: { song: { select: { bandId: true } } },
  });
  if (!songFile) {
    return new NextResponse("Not found", { status: 404 });
  }

  const membership = await prisma.membership.findUnique({
    where: { userId_bandId: { userId: session.user.id, bandId: songFile.song.bandId } },
  });
  if (!membership || isGuestAccessExpired(membership)) {
    return new NextResponse("Forbidden", { status: 403 });
  }

  if (!canSeeSongFile(membership, songFile)) {
    return new NextResponse("Forbidden", { status: 403 });
  }

  // Privat, aber im Browser-Cache erlaubt: sonst laedt der Player die Datei
  // bei jedem Spulvorgang komplett neu.
  return storedFileResponse(request, songFile, "private, max-age=3600");
}
