import { NextResponse } from "next/server";
import { isGuestAccessExpired } from "@/lib/access";
import { auth } from "@/lib/auth";
import { canDownloadStems, canManageStems, permissionsForRole } from "@/lib/band-permissions";
import { getEnabledFeatures } from "@/lib/features";
import { prisma } from "@/lib/prisma";
import { canSeeSongFile } from "@/lib/song-file-access";

const unauthorized = () => new NextResponse("Unauthorized", { status: 401 });
const forbidden = () => new NextResponse("Forbidden", { status: 403 });
const notFound = () => new NextResponse("Not found", { status: 404 });

/** Mitgliedschaft samt Rechten; null, wenn die Person hier keine Spuren nutzen darf. */
async function stemMembership(userId: string, bandId: string) {
  const [membership, financeAdmin] = await Promise.all([
    prisma.membership.findUnique({ where: { userId_bandId: { userId, bandId } }, include: { band: true } }),
    prisma.bandFinanceAdmin.findUnique({ where: { bandId_userId: { bandId, userId } }, select: { id: true } }),
  ]);
  if (!membership || isGuestAccessExpired(membership) || !getEnabledFeatures(membership.band).stems) return null;
  const perms = {
    role: membership.role,
    isFinanceAdmin: financeAdmin !== null,
    permissions: permissionsForRole(membership.role, membership.band),
  };
  return { membership, perms };
}

/**
 * Zugriff auf eine einzelne Spur ueber die API-Adressen. "listen" und "download"
 * gelten nur fuer fertige Saetze, "upload" nur fuer eigene, noch unfertige.
 */
export async function authorizeStem(stemId: string, purpose: "listen" | "download" | "upload") {
  const session = await auth();
  if (!session?.user) return unauthorized();
  const userId = session.user.id;

  const stem = await prisma.stem.findUnique({
    where: { id: stemId },
    include: { stemSet: { include: { songFile: { include: { song: { select: { bandId: true } } } } } } },
  });
  if (!stem) return notFound();

  const { songFile, songId, createdById } = stem.stemSet;
  const { bandId } = songFile.song;
  const access = await stemMembership(userId, bandId);
  if (!access || !canSeeSongFile(access.membership, songFile)) return forbidden();

  if (purpose === "download" && !canDownloadStems(access.perms)) return forbidden();
  if (purpose === "upload") {
    if (!canManageStems(access.perms) || createdById !== userId || songId !== null) return forbidden();
  } else if (songId === null) {
    return notFound();
  }
  return { stem, bandId };
}

/** Darf die Person zu diesem Song Spuren hochladen? */
export async function authorizeStemUpload(songId: string) {
  const session = await auth();
  if (!session?.user) return unauthorized();
  const song = await prisma.song.findUnique({ where: { id: songId }, select: { bandId: true, title: true } });
  if (!song) return notFound();
  const access = await stemMembership(session.user.id, song.bandId);
  if (!access || !canManageStems(access.perms)) return forbidden();
  return { song, userId: session.user.id };
}
