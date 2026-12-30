import { FileAudio, FileMusic, FileText, FileVideo, Lock, Metronome, Users } from "lucide-react";
import { useTranslations } from "next-intl";
import { SongAudioPlayer } from "@/components/song-audio-player";
import { ScoreAudioBadge } from "@/components/score-audio-badge";
import { ScoreLink } from "@/components/score-link";
import { StemBadge } from "@/components/stems/stem-badge";
import { SyncBadge } from "@/components/sync-badge";
import { isPlayableAudio, isPlayableVideo } from "@/lib/media";
import { canSyncRecording } from "@/lib/score/sync-access";
import { isScoreFile, practiceHref, syncHref } from "@/lib/score/files";
import { FileActionsMenu } from "@/components/file-actions-menu";
import {
  deleteSongFileAction,
  setStageFileAction,
  updateSongFileAction,
} from "@/app/(app)/bands/[bandId]/songs/actions";
import { deleteStemsAction } from "@/app/(app)/bands/[bandId]/songs/stem-actions";
import { getSongFileVisibilityOptions } from "@/lib/band-file-categories";

type SongFileItem = {
  id: string;
  filename: string;
  mimeType: string;
  size: number;
  visibility: "PRIVATE" | "BAND";
  /** null, wenn das hochladende Konto inzwischen geloescht wurde (siehe deleteAccountAction) - dann ohne jeden Hinweis auf die Person angezeigt. */
  uploadedBy: { name: string } | null;
  uploadedById: string | null;
  /** Notendatei, mit der diese Aufnahme synchronisiert ist. */
  syncedScore?: { id: string; filename: string } | null;
  /** Aufnahmen, die mit dieser Notendatei synchronisiert sind. */
  syncedRecordings?: string[];
};

function fileIcon(filename: string) {
  const ext = filename.split(".").pop()?.toLowerCase();
  if (["mp3", "wav", "ogg", "m4a"].includes(ext ?? "")) return FileAudio;
  if (isPlayableVideo(filename)) return FileVideo;
  if (ext === "pdf") return FileText;
  return FileMusic;
}

function formatSize(bytes: number) {
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function SongFileList({
  bandId,
  songId,
  files,
  currentUserId,
  isAdmin,
  playerEnabled,
  audioFileIds,
  stageFileId,
  canManageSong = false,
  stems = null,
  stemsEnabled = false,
  canManageStems = false,
}: {
  bandId: string;
  songId: string;
  files: SongFileItem[];
  currentUserId: string;
  isAdmin: boolean;
  /** Medienplayer der Band eingeschaltet: Abspielen, Uebungsmodus und "Noten oeffnen". */
  playerEnabled: boolean;
  /** Notendateien mit enthaltener Originalaufnahme. */
  audioFileIds?: Set<string>;
  /** Notendatei fuer Metronom und Buehne; nur gesetzt, wenn mehrere in Frage kommen. */
  stageFileId?: string;
  canManageSong?: boolean;
  /** Getrennte Spuren des Songs und die Datei, zu der sie gehoeren (auch bei abgeschalteter Mehrspur). */
  stems?: { fileId: string; filename: string; count: number } | null;
  stemsEnabled?: boolean;
  /** Recht "Spuren trennen" bei eingeschalteter Mehrspur. */
  canManageStems?: boolean;
}) {
  const t = useTranslations("songs.fileList");
  const tUpload = useTranslations("songs.fileUpload");
  const tStems = useTranslations("stems");
  const tSync = useTranslations("score.sync");
  if (files.length === 0) {
    return <p className="text-sm text-muted">{t("noFiles")}</p>;
  }

  const scoreFiles = files.filter((f) => isScoreFile(f.filename));
  return (
    <div className="space-y-2">
      {files.map((file) => {
        const Icon = fileIcon(file.filename);
        const canDelete = isAdmin || file.uploadedById === currentUserId;
        const ownStems = stems?.fileId === file.id ? stems : null;
        const isAudio = isPlayableAudio(file.filename, file.mimeType);
        const isVideo = isPlayableVideo(file.filename);
        const showPlayer = playerEnabled && isAudio;
        const syncEntries =
          playerEnabled &&
          (isAudio || isVideo) &&
          !file.syncedScore &&
          canSyncRecording(file, { userId: currentUserId, canEditSong: canManageSong })
            ? scoreFiles.map((score) => ({
                label: scoreFiles.length > 1 ? tSync("menuWith", { filename: score.filename }) : tSync("menu"),
                href: syncHref(bandId, songId, score.id, file.id),
              }))
            : [];
        const canSetStage =
          canManageSong &&
          stageFileId !== undefined &&
          file.id !== stageFileId &&
          file.visibility === "BAND" &&
          isScoreFile(file.filename);
        const canManageOwnStems = canManageStems && isAudio && file.visibility === "BAND";
        return (
          <div key={file.id} className="rounded-lg border border-border px-3 py-2">
          <div className="flex flex-wrap items-center gap-3">
            <Icon className="h-5 w-5 shrink-0 text-muted" />
            {/* Schmal: Angaben unter dem Namen, sonst bliebe vom Dateinamen nichts uebrig. */}
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1">
            <a
              href={`/api/song-files/${file.id}`}
              target="_blank"
              rel="noreferrer"
              className="w-full min-w-0 truncate text-sm font-medium sm:w-auto sm:flex-1 text-foreground hover:text-primary hover:underline"
            >
              {file.filename}
            </a>
            {audioFileIds?.has(file.id) && <ScoreAudioBadge />}
            {file.id === stageFileId && (
              <span
                className="inline-flex shrink-0 items-center gap-1 rounded-full bg-surface-muted px-2 py-0.5 text-xs text-muted"
                title={t("stageFileTitle")}
              >
                <Metronome className="h-3 w-3" aria-hidden />
                {t("stageFile")}
              </span>
            )}
            {playerEnabled && file.syncedScore && (
              <SyncBadge
                scoreFilename={file.syncedScore.filename}
                href={`${practiceHref(bandId, songId, file.syncedScore.id)}?recording=${file.id}`}
              />
            )}
            {stemsEnabled && ownStems && <StemBadge count={ownStems.count} />}
            <span className="shrink-0 text-xs text-muted">{formatSize(file.size)}</span>
            <span
              className="inline-flex shrink-0 items-center gap-1 rounded-full bg-surface-muted px-2 py-0.5 text-xs text-muted"
              title={
                file.uploadedBy
                  ? file.visibility === "PRIVATE"
                    ? t("uploadedByPrivate", { name: file.uploadedBy.name })
                    : t("uploadedByBand", { name: file.uploadedBy.name })
                  : file.visibility === "PRIVATE"
                    ? t("uploadedByPrivateUnknown")
                    : t("uploadedByBandUnknown")
              }
            >
              {file.visibility === "PRIVATE" ? (
                <Lock className="h-3 w-3" />
              ) : (
                <Users className="h-3 w-3" />
              )}
              {file.uploadedBy?.name}
            </span>
            </div>
            {playerEnabled && isScoreFile(file.filename) && (
              <ScoreLink href={practiceHref(bandId, songId, file.id)} filename={file.filename} />
            )}
            {(canDelete || canManageOwnStems || canSetStage || syncEntries.length > 0) && (
              <FileActionsMenu
                filename={file.filename}
                edit={canDelete ? {
                  visibility: file.visibility,
                  visibilityOptions: getSongFileVisibilityOptions(tUpload).filter(
                    // Ohne "Songs bearbeiten" darf eine private Datei nicht fuer die Band freigegeben werden.
                    (v) =>
                      (canManageSong || file.visibility === "BAND" || v.value === "PRIVATE") &&
                      !(ownStems && v.value === "PRIVATE")
                  ),
                  visibilityHint: ownStems ? tStems("privateHint") : undefined,
                  action: updateSongFileAction.bind(null, bandId, songId, file.id),
                } : undefined}
                stems={
                  canManageOwnStems
                    ? {
                        upload: { bandId, songId, fileId: file.id, existing: stems },
                        remove: ownStems
                          ? {
                              label: tStems("remove"),
                              confirmMessage: tStems("removeConfirm", { count: ownStems.count }),
                              action: deleteStemsAction.bind(null, bandId, file.id),
                            }
                          : undefined,
                      }
                    : undefined
                }
                sync={syncEntries}
                stage={
                  canSetStage
                    ? { label: t("useForStage"), action: setStageFileAction.bind(null, bandId, songId, file.id) }
                    : undefined
                }
                remove={canDelete ? {
                  action: deleteSongFileAction.bind(null, bandId, songId, file.id),
                  confirmMessage: [
                    ownStems && tStems("deletedWithFile", { count: ownStems.count }),
                    file.syncedRecordings?.length &&
                      tSync("deletedWithScore", { names: file.syncedRecordings.join(", ") }),
                    t("deleteConfirm"),
                  ]
                    .filter(Boolean)
                    .join("\n\n"),
                } : undefined}
              />
            )}
          </div>
          {playerEnabled && isVideo && (
            <video
              controls
              playsInline
              preload="metadata"
              src={`/api/song-files/${file.id}`}
              aria-label={file.filename}
              className="mt-2 max-h-80 w-full rounded-md bg-black"
            />
          )}
          {showPlayer && (
            <div className="mt-2">
              <SongAudioPlayer
                src={`/api/song-files/${file.id}`}
                filename={file.filename}
                practiceHref={practiceHref(bandId, songId, file.id)}
                separateHref={canManageOwnStems ? `/bands/${bandId}/songs/${songId}/stems/${file.id}` : undefined}
              />
            </div>
          )}
          </div>
        );
      })}
    </div>
  );
}
