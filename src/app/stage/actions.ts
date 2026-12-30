"use server";

import { requireMembership } from "@/lib/access";
import { prisma } from "@/lib/prisma";

/** Merkt sich, welche Spur eine Person in der Buehnenanzeige dieses Songs sieht. */
export async function saveStageTrackAction(songId: string, track: { name: string; index: number }) {
  const song = await prisma.song.findUnique({ where: { id: String(songId) }, select: { bandId: true } });
  if (!song) return;
  const { user } = await requireMembership(song.bandId);
  if (!Number.isInteger(track.index) || track.index < 0 || track.index > 999) return;
  const data = { trackName: String(track.name).slice(0, 200), trackIndex: track.index };
  await prisma.stageTrack.upsert({
    where: { songId_userId: { songId, userId: user.id } },
    create: { songId, userId: user.id, ...data },
    update: data,
  });
}
