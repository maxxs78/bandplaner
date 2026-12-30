import { notFound, redirect } from "next/navigation";
import { requireMembership } from "@/lib/access";
import { getEnabledFeatures } from "@/lib/features";
import { prisma } from "@/lib/prisma";
import { STAGE_PACKET_VERSION, stageSongInclude, toStageSong } from "@/lib/stage-data";
import { ownInstruments } from "@/lib/score/stage-roles";
import { StageView } from "@/components/stage-view";

/** Buehnenseite fuer einen einzelnen Song. */
export default async function StageSongPage({ params }: { params: Promise<{ songId: string }> }) {
  const { songId } = await params;
  const meta = await prisma.song.findUnique({ where: { id: songId }, select: { bandId: true } });
  if (!meta) notFound();
  const { user, membership } = await requireMembership(meta.bandId);
  const song = await prisma.song.findUnique({ where: { id: songId }, include: stageSongInclude(user.id) });
  if (!song) notFound();
  const features = getEnabledFeatures(membership.band);
  const songHref = `/bands/${song.bandId}/songs/${songId}`;
  if (!features.metronome) redirect(songHref);

  return (
    <StageView
      packet={{
        version: STAGE_PACKET_VERSION,
        title: membership.band.name,
        backHref: songHref,
        instruments: await ownInstruments(song.bandId, user.id),
        stations: [
          {
            id: song.id,
            number: null,
            title: song.title,
            section: null,
            key: song.playedKey ?? song.key,
            note: null,
            segueToNext: false,
            song: toStageSong(song, features.mediaPlayer),
          },
        ],
      }}
    />
  );
}
