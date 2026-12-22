import { notFound, redirect } from "next/navigation";
import { requireMembership } from "@/lib/access";
import { getEnabledFeatures } from "@/lib/features";
import { prisma } from "@/lib/prisma";
import { STAGE_PACKET_VERSION, toStageSong } from "@/lib/stage-data";
import { StageView } from "@/components/stage-view";

/** Buehnenseite fuer einen einzelnen Song. */
export default async function StageSongPage({ params }: { params: Promise<{ songId: string }> }) {
  const { songId } = await params;
  const song = await prisma.song.findUnique({ where: { id: songId } });
  if (!song) notFound();
  const { membership } = await requireMembership(song.bandId);
  const songHref = `/bands/${song.bandId}/songs/${songId}`;
  if (!getEnabledFeatures(membership.band).metronome) redirect(songHref);

  return (
    <StageView
      packet={{
        version: STAGE_PACKET_VERSION,
        title: membership.band.name,
        backHref: songHref,
        stations: [
          {
            id: song.id,
            number: null,
            title: song.title,
            section: null,
            key: song.playedKey ?? song.key,
            note: null,
            segueToNext: false,
            song: toStageSong(song),
          },
        ],
      }}
    />
  );
}
