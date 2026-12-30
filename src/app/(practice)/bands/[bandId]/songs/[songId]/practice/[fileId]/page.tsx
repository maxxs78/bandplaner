import { notFound, redirect } from "next/navigation";
import { requireMembership } from "@/lib/access";
import { getEnabledFeatures } from "@/lib/features";
import { isPlayableAudio } from "@/lib/media";
import { prisma } from "@/lib/prisma";
import { canSeeSongFile } from "@/lib/song-file-access";
import { isScoreFile, practiceHref } from "@/lib/score/files";
import {
  deletePracticeLoopAction,
  savePracticeLoopAction,
  updateSongClickSettingsAction,
} from "@/app/(app)/bands/[bandId]/songs/actions";
import { AudioPracticeLoader, ScorePracticeLoader } from "@/components/practice/practice-loader";

/**
 * Uebungsmodus zu einer Audio- oder Notendatei eines Songs. Eigene Routengruppe,
 * damit er ohne Kopfzeile und Bandnavigation den ganzen Bildschirm hat.
 */
export default async function PracticePage({
  params,
  searchParams,
}: {
  params: Promise<{ bandId: string; songId: string; fileId: string }>;
  searchParams: Promise<{ from?: string | string[] }>;
}) {
  const [{ bandId, songId, fileId }, { from }] = await Promise.all([params, searchParams]);
  const { user, membership, can } = await requireMembership(bandId);
  const songHref = `/bands/${bandId}/songs/${songId}`;
  const features = getEnabledFeatures(membership.band);
  if (!features.mediaPlayer) redirect(songHref);

  const song = await prisma.song.findUnique({
    where: { id: songId, bandId },
    include: {
      files: { orderBy: { createdAt: "desc" } },
      practiceLoops: { orderBy: [{ startBar: "asc" }, { startSec: "asc" }] },
    },
  });
  if (!song) notFound();
  const files = song.files.filter(
    (f) => canSeeSongFile(membership, f) && (isScoreFile(f.filename) || isPlayableAudio(f.filename, f.mimeType))
  );
  const file = files.find((f) => f.id === fileId);
  if (!file) notFound();

  const origin = typeof from === "string" && /^[a-z0-9]+$/i.test(from) ? from : undefined;
  let backHref = songHref;
  if (origin === "files") backHref = `/bands/${bandId}/files`;
  else if (origin) backHref = `/bands/${bandId}/setlists/${origin}`;

  const canEditSong = can("songs", "EDIT");
  const practiceSong = {
    bandId,
    songId,
    title: song.title,
    songKey: song.key,
    playedKey: song.playedKey,
    backHref,
    files: files.map((f) => ({ id: f.id, filename: f.filename, href: practiceHref(bandId, songId, f.id, origin) })),
  };
  const sections = song.practiceLoops.map((l) => ({
    id: l.id,
    name: l.name,
    startSec: l.startSec,
    endSec: l.endSec,
    startBar: l.startBar,
    endBar: l.endBar,
    canDelete: canEditSong || l.createdById === user.id,
  }));
  const common = {
    song: practiceSong,
    fileId: file.id,
    fileUrl: `/api/song-files/${file.id}`,
    sections,
    saveSectionAction: savePracticeLoopAction.bind(null, bandId, songId),
    deleteSectionAction: deletePracticeLoopAction.bind(null, bandId, songId),
  };

  // Beim Wechsel der Datei beginnt die Ansicht von vorn (key).
  if (isScoreFile(file.filename)) return <ScorePracticeLoader key={file.id} {...common} />;
  return (
    <AudioPracticeLoader
      key={file.id}
      {...common}
      songBpm={song.bpm}
      keyDetectionEnabled={features.keyDetection}
      timeSignature={song.timeSignature}
      countInBeats={song.countInBeats}
      clickOffsetMs={song.clickOffsetMs}
      clickPattern={song.clickPattern}
      clickBeatUnit={song.clickBeatUnit}
      canManageSong={canEditSong}
      saveClickSettingsAction={updateSongClickSettingsAction.bind(null, bandId, songId)}
    />
  );
}
