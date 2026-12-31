import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { requireMembership, canManageBandContent } from "@/lib/access";
import { prisma } from "@/lib/prisma";
import { getEnabledFeatures } from "@/lib/features";
import { filesWithEmbeddedAudio } from "@/lib/score/embedded-audio";
import { isPlayableVideo } from "@/lib/media";
import { syncedRecordingNames, syncPartners } from "@/lib/score/sync-access";
import { isScoreFile, practiceHref, recordingHref } from "@/lib/score/files";
import { equipmentVisibleInBand } from "@/lib/equipment-visibility";
import { Card } from "@/components/ui/card";
import { BandFileLinkFields, BandFileUpload } from "@/components/band-file-upload";
import { FileList, type FileListItem } from "@/components/file-list";
import { deleteBandFileAction, updateBandFileAction } from "./actions";
import { bandFileStorageUsage, bandStorageQuotaBytes } from "@/lib/band-storage";
import { deleteSongFileAction, updateSongFileAction } from "../songs/actions";
import { BAND_FILE_CATEGORIES, getBandFileCategoryLabels } from "@/lib/band-file-categories";
import type { BandFileCategory } from "@/generated/prisma/client";
import clsx from "clsx";

const AUDIO_EXTENSIONS = new Set(["mp3", "wav", "ogg", "m4a"]);

/** Song-Dateien (Audio/PDF/Guitar Pro) haben keine eigene Kategorie - für die zentrale
 * Übersicht werden sie anhand des Dateityps auf Aufnahmen, Videos bzw. Noten abgebildet. */
function categoryForSongFile(filename: string): BandFileCategory {
  const ext = filename.split(".").pop()?.toLowerCase() ?? "";
  if (isPlayableVideo(filename)) return "VIDEOS";
  return AUDIO_EXTENSIONS.has(ext) ? "RECORDINGS" : "NOTES";
}

export default async function FilesPage({
  params,
  searchParams,
}: {
  params: Promise<{ bandId: string }>;
  searchParams: Promise<{ category?: string }>;
}) {
  const { bandId } = await params;
  const { user, membership, isFinanceAdmin, can } = await requireMembership(bandId);
  const canUpload = can("files", "CONTRIBUTE");
  const isAdmin = canManageBandContent(membership.role, isFinanceAdmin);
  const features = getEnabledFeatures(membership.band);
  const { category } = await searchParams;
  const t = await getTranslations("bandFiles");
  const categoryLabels = getBandFileCategoryLabels(t);
  const categoryFilters: { value: BandFileCategory | undefined; label: string }[] = [
    { value: undefined, label: t("filterAll") },
    ...BAND_FILE_CATEGORIES.map((value) => ({ value, label: categoryLabels[value] })),
  ];

  const [bandFiles, songFiles, events, songs, equipment, locations, usedBytes, quotaBytes] = await Promise.all([
    prisma.bandFile.findMany({
      where: { bandId, ...(category ? { category: category as BandFileCategory } : {}) },
      orderBy: { createdAt: "desc" },
      include: {
        uploadedBy: { select: { name: true } },
        events: { select: { id: true, title: true } },
        songs: { select: { id: true, title: true } },
        equipment: { select: { id: true, name: true } },
        locations: { select: { id: true, name: true } },
      },
    }),
    prisma.songFile.findMany({
      where: {
        song: { bandId },
        ...(isAdmin ? {} : { OR: [{ visibility: "BAND" }, { uploadedById: user.id }] }),
      },
      orderBy: { createdAt: "desc" },
      include: {
        uploadedBy: { select: { name: true } },
        song: { select: { id: true, title: true, bandId: true } },
        sync: { include: { scoreFile: true } },
        syncedRecordings: { include: { recording: true } },
        stemSets: { where: { songId: { not: null } }, select: { _count: { select: { stems: true } } } },
      },
    }),
    prisma.event.findMany({
      where: { bandId, startsAt: { gte: new Date() } },
      orderBy: { startsAt: "asc" },
      select: { id: true, title: true },
      take: 50,
    }),
    prisma.song.findMany({
      where: { bandId, status: { notIn: ["PROPOSED", "ARCHIVED"] } },
      orderBy: { title: "asc" },
      select: { id: true, title: true },
    }),
    prisma.equipment.findMany({
      where: equipmentVisibleInBand(bandId),
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
    features.locations
      ? prisma.location.findMany({ where: { bandId }, orderBy: { name: "asc" }, select: { id: true, name: true } })
      : Promise.resolve([]),
    bandFileStorageUsage(bandId),
    bandStorageQuotaBytes(),
  ]);

  const fromBandFiles: FileListItem[] = bandFiles.map((f) => ({
    id: f.id,
    filename: f.filename,
    size: f.size,
    category: f.category,
    visibility: f.visibility,
    rawVisibility: f.visibility,
    kind: "band" as const,
    shareToken: f.shareToken,
    uploadedBy: f.uploadedBy,
    uploadedById: f.uploadedById,
    songs: f.songs,
    events: f.events,
    equipment: f.equipment,
    locations: f.locations,
    downloadHref: `/api/band-files/${f.id}`,
    deleteAction: deleteBandFileAction.bind(null, bandId, f.id),
    updateAction: updateBandFileAction.bind(null, bandId, f.id),
  }));

  const tSync = await getTranslations("score.sync");
  const audioFileIds = features.mediaPlayer ? await filesWithEmbeddedAudio(songFiles) : null;
  const syncBadgeOf = (f: (typeof songFiles)[number]) => {
    const partners = features.mediaPlayer ? syncPartners(membership, f) : null;
    return partners
      ? {
          names: partners.names,
          href: recordingHref(bandId, f.song.id, partners.scoreFileId, partners.recordingId, "files"),
        }
      : undefined;
  };
  const fromSongFiles: FileListItem[] = songFiles
    .filter((f) => !category || categoryForSongFile(f.filename) === category)
    .map((f) => ({
      id: f.id,
      filename: f.filename,
      size: f.size,
      category: categoryForSongFile(f.filename),
      visibility: f.visibility === "PRIVATE" ? "PRIVATE" : "INTERNAL",
      rawVisibility: f.visibility,
      kind: "song" as const,
      uploadedBy: f.uploadedBy,
      uploadedById: f.uploadedById,
      songs: [{ id: f.song.id, title: f.song.title }],
      downloadHref: `/api/song-files/${f.id}`,
      scoreHref:
        features.mediaPlayer && isScoreFile(f.filename) ? practiceHref(bandId, f.song.id, f.id, "files") : undefined,
      hasAudio: audioFileIds?.has(f.id),
      syncBadge: syncBadgeOf(f),
      syncedRecordings: syncedRecordingNames(membership, f.syncedRecordings, tSync("hiddenRecordings")),
      stems: f.stemSets[0] && {
        count: f.stemSets[0]._count.stems,
        href: features.stems ? practiceHref(bandId, f.song.id, f.id, "files") : undefined,
      },
      deleteAction: deleteSongFileAction.bind(null, bandId, f.song.id, f.id),
      updateAction: updateSongFileAction.bind(null, bandId, f.song.id, f.id),
    }));

  const files = [...fromBandFiles, ...fromSongFiles].sort((a, b) => a.filename.localeCompare(b.filename));

  const usedMb = usedBytes / (1024 * 1024);
  const quotaMb = quotaBytes / (1024 * 1024);
  const usedPct = Math.min(100, (usedBytes / quotaBytes) * 100);

  return (
    <div>
      <h1 className="text-xl font-semibold text-foreground">{t("title")}</h1>

      <Card className="mt-4">
        <div className="flex items-center justify-between text-sm">
          <span className="text-foreground">{t("storage")}</span>
          <span className="text-muted">
            {t("storageUsed", { used: usedMb.toFixed(0), quota: quotaMb.toFixed(0) })}
          </span>
        </div>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-surface-muted">
          <div
            className={clsx(
              "h-full rounded-full",
              usedPct > 90 ? "bg-danger" : usedPct > 70 ? "bg-warning" : "bg-primary"
            )}
            style={{ width: `${usedPct}%` }}
          />
        </div>
      </Card>

      {canUpload && (
        <Card className="mt-4">
          <h2 className="font-semibold text-foreground">{t("uploadTitle")}</h2>
          <p className="mt-1 text-xs text-muted">{t("uploadHint")}</p>
          <div className="mt-3">
            <BandFileUpload bandId={bandId} publicLinksEnabled={membership.band.publicFileLinksEnabled}>
              <BandFileLinkFields
                events={events}
                songs={songs}
                equipment={features.equipment ? equipment : undefined}
                locations={features.locations ? locations : undefined}
              />
            </BandFileUpload>
          </div>
        </Card>
      )}

      <div className="mt-4 flex flex-wrap gap-1 rounded-lg border border-border p-1">
        {categoryFilters.map((f) => (
          <Link
            key={f.label}
            href={`/bands/${bandId}/files${f.value ? `?category=${f.value}` : ""}`}
          >
            <span
              className={clsx(
                "inline-block rounded-md px-3 py-1 text-sm",
                (category ?? undefined) === f.value ? "bg-primary text-primary-foreground" : "text-muted"
              )}
            >
              {f.label}
            </span>
          </Link>
        ))}
      </div>

      <div className="mt-4">
        <FileList
          files={files}
          currentUserId={user.id}
          isAdmin={isAdmin}
          equipmentEnabled={features.equipment}
          locationsEnabled={features.locations}
          publicLinksEnabled={membership.band.publicFileLinksEnabled}
        />
      </div>
    </div>
  );
}
