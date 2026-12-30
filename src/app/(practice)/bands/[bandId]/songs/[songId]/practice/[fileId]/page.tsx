import { notFound, redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { requireMembership } from "@/lib/access";
import { canDownloadStems } from "@/lib/band-permissions";
import { getEnabledFeatures } from "@/lib/features";
import { isPlayableAudio, isPlayableVideo } from "@/lib/media";
import { prisma } from "@/lib/prisma";
import { canSeeSongFile } from "@/lib/song-file-access";
import { isScoreFile, practiceHref, syncHref } from "@/lib/score/files";
import { canSyncRecording, isRecording, readBarGrid, readSyncPoints, visibleSync } from "@/lib/score/sync-access";
import { hasHighSoundPack } from "@/lib/sound-pack";
import { ownStemRoles, toOwnStemLevel } from "@/lib/stem-roles";
import {
  deletePracticeLoopAction,
  savePracticeLoopAction,
} from "@/app/(app)/bands/[bandId]/songs/actions";
import { deleteScoreSyncAction, saveScoreSyncAction } from "@/app/(app)/bands/[bandId]/songs/sync-actions";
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
  /** "recording": Aufnahme, mit der die Noten beginnen; "sync": diese Aufnahme synchronisieren. */
  searchParams: Promise<{ from?: string | string[]; recording?: string | string[]; sync?: string | string[] }>;
}) {
  const [{ bandId, songId, fileId }, { from, recording, sync: syncParam }] = await Promise.all([params, searchParams]);
  const { user, membership, perms, can } = await requireMembership(bandId);
  const songHref = `/bands/${bandId}/songs/${songId}`;
  const features = getEnabledFeatures(membership.band);
  if (!features.mediaPlayer) redirect(songHref);

  const song = await prisma.song.findUnique({
    where: { id: songId, bandId },
    include: {
      files: { orderBy: { createdAt: "desc" }, include: { sync: { include: { scoreFile: true } } } },
      practiceLoops: { orderBy: [{ startBar: "asc" }, { startSec: "asc" }] },
      stemSet: { include: { stems: { orderBy: { order: "asc" }, select: { id: true, role: true, name: true } } } },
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

  const stemSet = features.stems && song.stemSet?.songFileId === file.id ? song.stemSet : null;
  const [ownRoles, account] = stemSet
    ? await Promise.all([
        prisma.bandLineupRole.findMany({
          where: { bandId, defaultAssigneeId: user.id, stemRole: { not: null } },
          select: { stemRole: true },
        }),
        prisma.user.findUniqueOrThrow({ where: { id: user.id }, select: { ownStemLevel: true } }),
      ])
    : [[], null];

  // Beim Wechsel der Datei beginnt die Ansicht von vorn (key).
  if (isScoreFile(file.filename)) {
    const tSync = await getTranslations("score.sync");
    const recordings = song.files
      .filter((f) => canSeeSongFile(membership, f) && isRecording(f))
      .map((f) => {
        const own = visibleSync(membership, f);
        return {
          id: f.id,
          filename: f.filename,
          url: `/api/song-files/${f.id}`,
          size: f.size,
          video: isPlayableVideo(f.filename),
          points: own?.scoreFileId === file.id ? readSyncPoints(own) : null,
          // Auch ein Abgleich mit fremden privaten Noten wird nicht ohne Rueckfrage ersetzt.
          otherScore:
            f.sync && f.sync.scoreFileId !== file.id ? (own?.scoreFile.filename ?? tSync("hiddenScore")) : null,
          canSync: canSyncRecording(f, { userId: user.id, canEditSong }),
        };
      });
    return (
      <ScorePracticeLoader
        key={file.id}
        {...common}
        recordings={recordings}
        openRecording={[syncParam ?? recording].flat()[0]}
        openSync={syncParam !== undefined}
        countInBeats={song.countInBeats || null}
        highSounds={await hasHighSoundPack()}
        saveSyncAction={saveScoreSyncAction.bind(null, bandId, file.id)}
        deleteSyncAction={deleteScoreSyncAction.bind(null, bandId)}
      />
    );
  }
  const sync = visibleSync(membership, file);
  const syncTargets = canSyncRecording(file, { userId: user.id, canEditSong })
    ? files
        .filter((f) => isScoreFile(f.filename))
        .map((f) => ({ id: f.id, filename: f.filename, href: syncHref(bandId, songId, f.id, file.id, origin) }))
    : null;
  return (
    <AudioPracticeLoader
      key={file.id}
      {...common}
      songBpm={song.bpm}
      keyDetectionEnabled={features.keyDetection}
      timeSignature={song.timeSignature}
      countInBeats={song.countInBeats}
      clickPattern={song.clickPattern}
      clickBeatUnit={song.clickBeatUnit}
      grid={sync ? readBarGrid(sync) : null}
      syncTargets={syncTargets}
      stems={
        stemSet
          ? {
              setId: stemSet.id,
              durationSec: stemSet.durationSec,
              tracks: stemSet.stems,
              ownRoles: ownStemRoles(
                ownRoles.map((r) => r.stemRole),
                stemSet.stems.map((s) => s.role)
              ),
              ownLevel: toOwnStemLevel(account?.ownStemLevel),
              canDownload: canDownloadStems(perms),
            }
          : undefined
      }
    />
  );
}
