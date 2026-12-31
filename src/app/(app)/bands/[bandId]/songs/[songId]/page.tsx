import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ExternalLink, Pencil, Save } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { requireMembership, canManageBand, canManageBandContent, canManageContent } from "@/lib/access";
import { prisma } from "@/lib/prisma";
import { Card, Badge } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/input";
import {
  deleteSongAction,
  saveNoteAction,
  saveSongCueAction,
  addSongLinkAction,
  deleteSongLinkAction,
  uploadSongFileAction,
  voteSongAction,
  adminDecideProposalAction,
  refreshSongMetadataAction,
  updateSongMetronomeAction,
} from "../actions";
import { hasRefreshableSongGaps } from "@/lib/song-metadata-lookup";
import { DeleteButton } from "@/components/delete-button";
import { RefreshCoverButton } from "@/components/refresh-cover-button";
import { CueAnnotationEditor } from "@/components/cue-annotation-editor";
import { SongLinkForm } from "@/components/song-link-form";
import { SongLinkDeleteButton } from "@/components/song-link-delete-button";
import { SongFileUpload } from "@/components/song-file-upload";
import { SongMetronome } from "@/components/song-metronome";
import { SongFileList } from "@/components/song-file-list";
import { SongVoteForm } from "@/components/song-vote-form";
import { SongVoteList } from "@/components/song-vote-list";
import { AdminProposalDecision } from "@/components/admin-proposal-decision";
import { SongStemUpload } from "@/components/stems/song-stem-upload";
import { SongFileBadges } from "@/components/song-file-badges";
import { canManageStems } from "@/lib/band-permissions";
import { isScoreFile, practiceHref, recordingHref } from "@/lib/score/files";
import { pickStageFile, stageCandidates } from "@/lib/score/stage-file";
import { syncedRecordingNames, syncPartners, visibleSync } from "@/lib/score/sync-access";
import { canSeeSongFile } from "@/lib/song-file-access";
import { parseCues } from "@/lib/setlist-cues";
import { getEnabledFeatures } from "@/lib/features";
import { getBandStemModels } from "@/lib/stem-model-access";
import { filesWithEmbeddedAudio } from "@/lib/score/embedded-audio";
import { getSongRehearsalHistory } from "@/lib/rehearsal-songs";
import { equipmentVisibleInBand } from "@/lib/equipment-visibility";
import { detectStreamingEmbed, isPlayableAudio, isPlayableVideo } from "@/lib/media";
import { SongEmbed } from "@/components/song-embed";

export default async function SongDetailPage({
  params,
}: {
  params: Promise<{ bandId: string; songId: string }>;
}) {
  const { bandId, songId } = await params;
  const { user, membership, isFinanceAdmin, perms, can } = await requireMembership(bandId);
  const canManage = canManageContent(membership.role);
  const canEditSong = can("songs", "EDIT");
  // Bewusst strikt (nur echte Admins): steuert Sichtbarkeit fremder privater Dateien
  // sowie das endgültige Löschen - beides nicht auf Finanzadmins erweitert.
  const isAdmin = canManageBand(membership.role);
  // Erweitert um Finanzadmins: Songs verwalten/überschreiben (Status setzen,
  // Vorschläge entscheiden, fremde hochgeladene Dateien umbenennen/löschen).
  const canManageSongs = canManageBandContent(membership.role, isFinanceAdmin);
  const features = getEnabledFeatures(membership.band);
  const t = await getTranslations("songs");
  const td = await getTranslations("songs.detail");
  const tSync = await getTranslations("score.sync");

  const song = await prisma.song.findUnique({
    where: { id: songId, bandId },
    include: {
      notes: { where: { userId: user.id } },
      links: { orderBy: { createdAt: "asc" } },
      files: {
        where: isAdmin ? {} : { OR: [{ visibility: "BAND" }, { uploadedById: user.id }] },
        orderBy: { createdAt: "desc" },
        include: {
          uploadedBy: { select: { name: true } },
          sync: { include: { scoreFile: true } },
          syncedRecordings: { include: { recording: true } },
        },
      },
      proposedBy: { select: { name: true } },
      stemSet: { include: { songFile: true, _count: { select: { stems: true } } } },
      votes: {
        orderBy: { createdAt: "asc" },
        include: { user: { select: { name: true } } },
      },
    },
  });
  if (!song) notFound();
  const audioFileIds = features.mediaPlayer ? await filesWithEmbeddedAudio(song.files) : undefined;

  const syncBadgeOf = (file: (typeof song.files)[number]) => {
    const partners = syncPartners(membership, file);
    return partners
      ? { names: partners.names, href: recordingHref(bandId, songId, partners.scoreFileId, partners.recordingId) }
      : undefined;
  };

  const stageFile = pickStageFile(song.files);
  // Auszuwaehlen gibt es nur etwas, wenn mehrere Notendateien in Frage kommen.
  const showStageFile = features.metronome && features.mediaPlayer && stageCandidates(song.files).length > 1;

  const stems = song.stemSet && {
    fileId: song.stemSet.songFileId,
    filename: song.stemSet.songFile.filename,
    count: song.stemSet._count.stems,
  };
  const stemModels = await getBandStemModels(membership.band);
  const showStems = features.stems && song.stemSet && canSeeSongFile(membership, song.stemSet.songFile) ? stems : null;

  const canDeleteSong = isAdmin && (song.status === "PROPOSED" || song.status === "ARCHIVED");
  const setlistUsages = canDeleteSong
    ? await prisma.setlistItem.findMany({
        where: { songId },
        select: { setlist: { select: { name: true } } },
        distinct: ["setlistId"],
      })
    : [];
  const setlistNames = setlistUsages.map((u) => u.setlist.name);
  const deleteConfirmMessage = [
    stems && td("deleteConfirmStems", { count: stems.count }),
    setlistNames.length > 0
      ? td("deleteConfirmWithSetlists", { count: setlistNames.length, names: setlistNames.join(", ") })
      : td("deleteConfirmSimple"),
  ]
    .filter(Boolean)
    .join("\n\n");

  const myNote = song.notes[0];
  const myVote = song.votes.find((v) => v.userId === user.id);
  const equipmentOptions = features.equipment
    ? await prisma.equipment.findMany({
        where: equipmentVisibleInBand(bandId),
        orderBy: { name: "asc" },
        select: { id: true, name: true, icon: true, color: true, category: true },
      })
    : [];
  const eligibleVoterCount =
    song.status === "PROPOSED"
      ? await prisma.membership.count({ where: { bandId, role: { not: "GUEST" } } })
      : 0;

  const rehearsalHistory = features.rehearsalTracking
    ? await getSongRehearsalHistory(songId, bandId)
    : [];

  const formatDuration = (sec: number | null) => {
    if (!sec) return null;
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${s.toString().padStart(2, "0")}`;
  };

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <Link
          href={`/bands/${bandId}/songs`}
          className="inline-flex items-center gap-1 text-sm text-muted hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" />
          {td("backToSongs")}
        </Link>
        <div className="mt-2 flex items-start justify-between gap-4">
          <div className="flex min-w-0 items-start gap-3">
            {/* Bewusst unabhaengig vom Medienplayer-Schalter: das Cover ist
                Song-Metadatum (siehe Songbibliothek), keine Player-Funktion. */}
            {song.coverUrl && (
              <div className="group relative z-0 shrink-0 hover:z-10">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={song.coverUrl}
                  alt=""
                  className="h-16 w-16 origin-top-left rounded-md border border-border object-cover shadow-sm transition-transform duration-200 ease-out group-hover:scale-[3.5] group-hover:shadow-lg"
                />
              </div>
            )}
            <h1 className="text-2xl font-semibold text-foreground">{song.title}</h1>
          </div>
          <div className="mt-1 flex max-w-[45%] shrink-0 flex-wrap items-center justify-end gap-1.5 sm:max-w-none sm:gap-2">
            <SongFileBadges
              audioCount={song.files.filter((f) => isPlayableAudio(f.filename, f.mimeType)).length}
              embeddedAudio={song.files.some((f) => audioFileIds?.has(f.id))}
              videoCount={song.files.filter((f) => isPlayableVideo(f.filename)).length}
              scoreCount={song.files.filter((f) => isScoreFile(f.filename)).length}
              stemCount={showStems?.count ?? 0}
              stemHref={showStems ? practiceHref(bandId, songId, showStems.fileId) : undefined}
            />
            {song.rejected && song.status === "ARCHIVED" && (
              <Badge variant="danger">{t("rejectedBadge")}</Badge>
            )}
            <Badge variant="accent">
              {song.status === "ACTIVE" ? td("activeStatusFull") : t(`statusLabels.${song.status}`)}
            </Badge>
          </div>
        </div>
        {song.proposedBy && (
          <p className="mt-1 text-sm text-muted">
            {song.status === "PROPOSED" ? td("proposedByPrefix") : td("createdByPrefix")}{" "}
            {td("byPerson", { name: song.proposedBy.name })}
          </p>
        )}
        {canEditSong && (
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <Link href={`/bands/${bandId}/songs/${songId}/edit`}>
              <Button variant="secondary" size="sm">
                <Pencil className="h-4 w-4" />
                {td("edit")}
              </Button>
            </Link>
            {hasRefreshableSongGaps(song) && (
              <RefreshCoverButton action={refreshSongMetadataAction.bind(null, bandId, songId)} />
            )}
            {canDeleteSong && (
              <DeleteButton
                action={deleteSongAction.bind(null, bandId, songId)}
                label={td("delete")}
                confirmMessage={deleteConfirmMessage}
              />
            )}
          </div>
        )}
        {isAdmin && !canDeleteSong && (
          <p className="mt-2 text-xs text-muted">{td("deleteRestriction")}</p>
        )}
      </div>

      {song.status === "PROPOSED" && (
        <Card>
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-foreground">{td("voting")}</h2>
            <span className="text-sm text-muted">
              {td("votesOf", { votes: song.votes.length, total: eligibleVoterCount })}
            </span>
          </div>
          <p className="mt-1 text-sm text-muted">{td("votingExplanation")}</p>

          {canManage && (
            <div className="mt-4">
              <SongVoteForm
                action={voteSongAction.bind(null, bandId, songId)}
                currentVote={myVote?.vote}
                currentComment={myVote?.comment ?? ""}
              />
            </div>
          )}

          <div className="mt-4 border-t border-border pt-4">
            <SongVoteList votes={song.votes} />
          </div>

          {canManageSongs && (
            <div className="mt-4 border-t border-border pt-4">
              <p className="mb-2 text-sm text-muted">{td("adminDecide")}</p>
              <AdminProposalDecision
                onApprove={adminDecideProposalAction.bind(null, bandId, songId, "APPROVE")}
                onReject={adminDecideProposalAction.bind(null, bandId, songId, "REJECT")}
              />
            </div>
          )}
        </Card>
      )}

      <Card>
        <h2 className="font-semibold text-foreground">{td("bandInfo")}</h2>
        <dl className="mt-3 grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
          <Info label={td("key")} value={song.key} noValue={td("noValue")} />
          <Info label={td("playedKey")} value={song.playedKey} noValue={td("noValue")} />
          <Info label={td("tempo")} value={song.bpm ? `${song.bpm} BPM` : null} noValue={td("noValue")} />
          <Info label={td("timeSignature")} value={song.timeSignature} noValue={td("noValue")} />
          <Info label={td("duration")} value={formatDuration(song.durationSec)} noValue={td("noValue")} />
          <Info label={td("genre")} value={song.genre} noValue={td("noValue")} />
          <Info label={td("artist")} value={song.artist} noValue={td("noValue")} />
          <Info label={td("album")} value={song.album} noValue={td("noValue")} />
          <Info label={td("releaseYear")} value={song.releaseYear?.toString()} noValue={td("noValue")} />
        </dl>
        {song.cast && (
          <div className="mt-4">
            <h3 className="text-sm font-medium text-foreground">{td("cast")}</h3>
            <p className="mt-1 whitespace-pre-wrap text-sm text-muted">{song.cast}</p>
          </div>
        )}
        {song.remarks && (
          <div className="mt-4">
            <h3 className="text-sm font-medium text-foreground">{td("notes")}</h3>
            <p className="mt-1 whitespace-pre-wrap text-sm text-muted">{song.remarks}</p>
          </div>
        )}
        {song.lyrics && (
          <div className="mt-4">
            <h3 className="text-sm font-medium text-foreground">{td("lyrics")}</h3>
            <p className="mt-1 whitespace-pre-wrap text-sm text-muted">{song.lyrics}</p>
          </div>
        )}
      </Card>

      {features.metronome && (
        <Card>
          <h2 className="font-semibold text-foreground">{t("metronome.title")}</h2>
          <SongMetronome
            key={song.id}
            timeSignature={song.timeSignature}
            countInBeats={song.countInBeats}
            stored={{
              bpm: song.bpm,
              clickPattern: song.clickPattern,
              clickSubdivision: song.clickSubdivision,
              clickBeatUnit: song.clickBeatUnit,
            }}
            canSave={canEditSong}
            scoreUrl={features.mediaPlayer && stageFile ? `/api/song-files/${stageFile.id}` : null}
            stageHref={`/stage/songs/${songId}`}
            saveAction={updateSongMetronomeAction.bind(null, bandId, songId)}
          />
        </Card>
      )}

      <Card>
        <h2 className="font-semibold text-foreground">{td("links")}</h2>
        <div className="mt-3 space-y-2">
          {song.links.length === 0 && (
            <p className="text-sm text-muted">{td("noLinks")}</p>
          )}
          {song.links.map((link) => {
            const embed = features.mediaPlayer ? detectStreamingEmbed(link.url) : null;
            return (
              <div key={link.id} className="rounded-lg border border-border px-3 py-2">
                <div className="flex items-center gap-2">
                  <a
                    href={link.url}
                    target="_blank"
                    rel="noreferrer"
                    className="flex min-w-0 flex-1 items-center gap-1.5 text-sm font-medium text-primary hover:underline"
                  >
                    <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{link.label || link.url}</span>
                  </a>
                  {canEditSong && (
                    <SongLinkDeleteButton
                      action={deleteSongLinkAction.bind(null, bandId, songId, link.id)}
                    />
                  )}
                </div>
                {embed && (
                  <div className="mt-2">
                    <SongEmbed embed={embed} label={link.label || td("linkedSource")} />
                  </div>
                )}
              </div>
            );
          })}
        </div>
        {canEditSong && (
          <div className="mt-3">
            <SongLinkForm action={addSongLinkAction.bind(null, bandId, songId)} />
          </div>
        )}
      </Card>

      <Card>
        <h2 className="font-semibold text-foreground">{td("files")}</h2>
        <p className="mt-1 text-sm text-muted">{td("filesDescription")}</p>
        <div className="mt-3">
          <SongFileList
            bandId={bandId}
            songId={songId}
            files={song.files.map((file) => ({
              ...file,
              syncBadge: syncBadgeOf(file),
              syncedScore: visibleSync(membership, file)?.scoreFile,
              syncedRecordings: syncedRecordingNames(membership, file.syncedRecordings, tSync("hiddenRecordings")),
            }))}
            currentUserId={user.id}
            isAdmin={canManageSongs}
            playerEnabled={features.mediaPlayer}
            audioFileIds={audioFileIds}
            stageFileId={showStageFile ? stageFile?.id : undefined}
            stems={stems}
            stemsEnabled={features.stems}
            canManageStems={features.stems && canManageStems(perms)}
            canSeparate={stemModels.length > 0}
            canManageSong={canEditSong}
          />
        </div>
        {(canManage || canEditSong) && (
          <div className="mt-4 border-t border-border pt-4">
            <SongFileUpload
              action={uploadSongFileAction.bind(null, bandId, songId)}
              songId={songId}
              privateOnly={!canEditSong}
            />
          </div>
        )}
        {features.stems && canManageStems(perms) && (
          <div className="mt-4 border-t border-border pt-4">
            <SongStemUpload bandId={bandId} songId={songId} existing={stems} />
          </div>
        )}
      </Card>

      {features.rehearsalTracking && rehearsalHistory.length > 0 && (
        <Card>
          <h2 className="font-semibold text-foreground">{td("rehearsalHistory.title")}</h2>
          <ul className="mt-3 space-y-1.5">
            {rehearsalHistory.map((h) => (
              <li
                key={h.eventId}
                className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg border border-border px-3 py-2 text-sm"
              >
                <span className="shrink-0 font-mono text-xs text-muted">
                  {h.startsAt.toISOString().slice(0, 10)}
                </span>
                <Link
                  href={`/bands/${bandId}/calendar/${h.eventId}`}
                  className="min-w-0 truncate text-foreground hover:underline"
                >
                  {h.title}
                </Link>
                {h.source === "setlist" && (
                  <span className="shrink-0 rounded-full bg-surface-muted px-2 py-0.5 text-[10px] font-medium text-muted">
                    {td("rehearsalHistory.fromSetlist")}
                  </span>
                )}
                {h.note && <span className="w-full text-xs italic text-muted">{h.note}</span>}
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card>
        <h2 className="font-semibold text-foreground">{td("myNotes")}</h2>
        <p className="mt-1 text-sm text-muted">{td("myNotesVisibility")}</p>
        <form action={saveNoteAction.bind(null, bandId, songId)} className="mt-3 space-y-3">
          <Textarea name="content" rows={4} defaultValue={myNote?.content ?? ""} placeholder={td("notesPlaceholder")} />
          <Button type="submit" size="sm">
            <Save className="h-4 w-4" />
            {td("saveNote")}
          </Button>
        </form>
      </Card>

      <Card>
        <h2 className="font-semibold text-foreground">{td("myCues")}</h2>
        <p className="mt-1 text-sm text-muted">{td("myCuesVisibility")}</p>
        <div className="mt-3">
          <CueAnnotationEditor
            defaultValues={{
              note: myNote?.shortNote ?? "",
              color: myNote?.color ?? null,
              cues: parseCues(myNote?.cues),
            }}
            onSave={saveSongCueAction.bind(null, bandId, songId)}
            equipmentOptions={equipmentOptions}
          />
        </div>
      </Card>
    </div>
  );
}

function Info({
  label,
  value,
  noValue,
}: {
  label: string;
  value: string | null | undefined;
  noValue: string;
}) {
  return (
    <div>
      <dt className="text-muted">{label}</dt>
      <dd className="text-foreground">{value || noValue}</dd>
    </div>
  );
}
