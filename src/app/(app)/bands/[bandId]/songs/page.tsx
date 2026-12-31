import Link from "next/link";
import { Plus } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { requireMembership, canManageBandContent, canManageContent } from "@/lib/access";
import { getEnabledFeatures } from "@/lib/features";
import { isPlayableAudio, isPlayableVideo } from "@/lib/media";
import { filesWithEmbeddedAudio } from "@/lib/score/embedded-audio";
import { isScoreFile } from "@/lib/score/files";
import { prisma } from "@/lib/prisma";
import { Button } from "@/components/ui/button";
import { SongList } from "@/components/song-list";
import clsx from "clsx";
import type { SongStatus } from "@/generated/prisma/client";

const statusVariant: Record<string, "warning" | "accent" | "success" | "default" | "danger"> = {
  PROPOSED: "warning",
  NEW: "accent",
  IN_PROGRESS: "warning",
  STAGE_READY: "accent",
  ACTIVE: "success",
  ARCHIVED: "default",
};

export default async function SongsPage({
  params,
  searchParams,
}: {
  params: Promise<{ bandId: string }>;
  searchParams: Promise<{ status?: string }>;
}) {
  const { bandId } = await params;
  const { user, membership, isFinanceAdmin } = await requireMembership(bandId);
  const canCreate = canManageContent(membership.role);
  const isAdmin = canManageBandContent(membership.role, isFinanceAdmin);
  const { stems: stemsEnabled, mediaPlayer } = getEnabledFeatures(membership.band);
  const { status } = await searchParams;
  const t = await getTranslations("songs");

  const songs = await prisma.song.findMany({
    where: {
      bandId,
      // Bei "Alle" werden archivierte Songs ausgeblendet - dafür gibt es den eigenen Filter "Archiviert".
      ...(status ? { status: status as SongStatus } : { status: { not: "ARCHIVED" } }),
    },
    orderBy: { title: "asc" },
    include: {
      stemSet: { select: { _count: { select: { stems: true } } } },
      // Wie auf der Song-Seite: private Dateien anderer bleiben auch als Kennzeichen unsichtbar.
      files: {
        where: isAdmin ? {} : { OR: [{ visibility: "BAND" }, { uploadedById: user.id }] },
        select: { id: true, filename: true, mimeType: true, storageKey: true, hasAudio: true },
      },
    },
  });

  // Abspielen laesst sich eine Aufnahme in der Notendatei nur mit dem Medienplayer.
  const embeddedAudio = mediaPlayer ? await filesWithEmbeddedAudio(songs.flatMap((s) => s.files)) : null;

  const filters = [
    { value: undefined, label: t("filterAll") },
    { value: "PROPOSED", label: t("filterProposed") },
    { value: "NEW", label: t("statusLabels.NEW") },
    { value: "IN_PROGRESS", label: t("statusLabels.IN_PROGRESS") },
    { value: "STAGE_READY", label: t("statusLabels.STAGE_READY") },
    { value: "ACTIVE", label: t("statusLabels.ACTIVE") },
    { value: "ARCHIVED", label: t("statusLabels.ARCHIVED") },
  ];

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1 rounded-lg border border-border p-1">
          {filters.map((f) => (
            <Link
              key={f.label}
              href={`/bands/${bandId}/songs${f.value ? `?status=${f.value}` : ""}`}
            >
              <span
                className={clsx(
                  "inline-block rounded-md px-3 py-1 text-sm",
                  (status ?? undefined) === f.value ? "bg-primary text-primary-foreground" : "text-muted"
                )}
              >
                {f.label}
              </span>
            </Link>
          ))}
        </div>
        {canCreate && (
          <Link href={`/bands/${bandId}/songs/new`}>
            <Button size="sm">
              <Plus className="h-4 w-4" />
              {isAdmin ? t("newButton") : t("proposeButton")}
            </Button>
          </Link>
        )}
      </div>

      <SongList
        bandId={bandId}
        songs={songs.map((song) => ({
          id: song.id,
          title: song.title,
          coverUrl: song.coverUrl,
          subtitle:
            [
              song.artist,
              song.playedKey && song.playedKey !== song.key
                ? t("keyWithPlayedKey", { key: song.key ?? "?", playedKey: song.playedKey })
                : song.key,
              song.bpm ? `${song.bpm} BPM` : null,
              song.genre,
            ]
              .filter(Boolean)
              .join(" · ") || t("noFurtherInfo"),
          statusLabel: t(`statusLabels.${song.status}`),
          statusVariant: statusVariant[song.status],
          rejected: song.rejected && song.status === "ARCHIVED",
          artist: song.artist,
          genre: song.genre,
          album: song.album,
          keyValue: song.key,
          bpmValue: song.bpm,
          createdAt: song.createdAt.toISOString(),
          audioCount: song.files.filter((f) => isPlayableAudio(f.filename, f.mimeType)).length,
          embeddedAudio: song.files.some((f) => embeddedAudio?.has(f.id)),
          videoCount: song.files.filter((f) => isPlayableVideo(f.filename)).length,
          scoreCount: song.files.filter((f) => isScoreFile(f.filename)).length,
          stemCount: stemsEnabled ? (song.stemSet?._count.stems ?? 0) : 0,
        }))}
        noSongsFoundText={t("noSongsFound")}
        noSearchResultsText={t("noSearchResults")}
        rejectedBadgeText={t("rejectedBadge")}
        listViewLabel={t("listView")}
        gridViewLabel={t("gridView")}
        searchPlaceholder={t("searchPlaceholder")}
        sortLabel={t("sort.label")}
        sortOptionLabels={{
          title: t("sort.title"),
          bpm: t("sort.bpm"),
          key: t("sort.key"),
          recent: t("sort.recent"),
        }}
        sortDirAscLabel={t("sort.directionAsc")}
        sortDirDescLabel={t("sort.directionDesc")}
      />
    </div>
  );
}
