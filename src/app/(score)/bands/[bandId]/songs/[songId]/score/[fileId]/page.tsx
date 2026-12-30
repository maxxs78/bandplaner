import { notFound, redirect } from "next/navigation";
import { requireMembership } from "@/lib/access";
import { getEnabledFeatures } from "@/lib/features";
import { prisma } from "@/lib/prisma";
import { canSeeSongFile } from "@/lib/song-file-access";
import { isScoreFile } from "@/lib/score/files";
import { ScoreViewLoader } from "@/components/score-view-loader";

/**
 * Notenseite zu einer Songdatei. Eigene Routengruppe, damit sie ohne Kopfzeile
 * und Bandnavigation den ganzen Bildschirm fuer das Notenblatt hat.
 */
export default async function ScorePage({
  params,
  searchParams,
}: {
  params: Promise<{ bandId: string; songId: string; fileId: string }>;
  searchParams: Promise<{ from?: string | string[] }>;
}) {
  const [{ bandId, songId, fileId }, { from }] = await Promise.all([params, searchParams]);
  const { membership } = await requireMembership(bandId);
  const songHref = `/bands/${bandId}/songs/${songId}`;
  if (!getEnabledFeatures(membership.band).scoreViewer) redirect(songHref);

  const file = await prisma.songFile.findFirst({
    where: { id: fileId, songId, song: { bandId } },
    include: { song: { select: { title: true, key: true, playedKey: true } } },
  });
  if (!file || !isScoreFile(file.filename) || !canSeeSongFile(membership, file)) notFound();

  let backHref = songHref;
  if (from === "files") backHref = `/bands/${bandId}/files`;
  else if (typeof from === "string" && /^[a-z0-9]+$/i.test(from)) backHref = `/bands/${bandId}/setlists/${from}`;

  return (
    <ScoreViewLoader
      fileUrl={`/api/song-files/${file.id}`}
      filename={file.filename}
      songTitle={file.song.title}
      songKey={file.song.key}
      playedKey={file.song.playedKey}
      backHref={backHref}
    />
  );
}
