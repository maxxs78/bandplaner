import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { StemSeparation } from "@/components/stems/stem-separation";
import { requireMembership } from "@/lib/access";
import { canDownloadStems, canManageStems } from "@/lib/band-permissions";
import { isPlayableAudio } from "@/lib/media";
import { prisma } from "@/lib/prisma";
import { practiceHref } from "@/lib/score/files";
import { getBandStemModels } from "@/lib/stem-model-access";

/** Trennt eine Audiodatei im Browser in Einzelspuren. */
export default async function StemSeparationPage({
  params,
}: {
  params: Promise<{ bandId: string; songId: string; fileId: string }>;
}) {
  const { bandId, songId, fileId } = await params;
  const { membership, perms } = await requireMembership(bandId);
  const songHref = `/bands/${bandId}/songs/${songId}`;
  const models = await getBandStemModels(membership.band);
  if (models.length === 0 || !canManageStems(perms)) redirect(songHref);

  const file = await prisma.songFile.findFirst({
    where: { id: fileId, songId, song: { bandId }, visibility: "BAND" },
    include: {
      song: {
        include: { stemSet: { include: { songFile: { select: { filename: true } }, _count: { select: { stems: true } } } } },
      },
    },
  });
  if (!file || !isPlayableAudio(file.filename, file.mimeType)) notFound();
  const { title, stemSet } = file.song;
  const t = await getTranslations("stems.separate");

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div>
        <Link href={songHref} className="inline-flex items-center gap-1 text-sm text-muted hover:text-foreground">
          <ArrowLeft className="h-4 w-4" aria-hidden />
          {title}
        </Link>
        <h1 className="mt-1 text-xl font-semibold text-foreground">{t("title")}</h1>
        <p className="break-words text-sm text-muted">{file.filename}</p>
      </div>
      <StemSeparation
        key={file.id}
        models={models}
        bandId={bandId}
        fileId={file.id}
        title={title}
        songHref={songHref}
        practiceHref={practiceHref(bandId, songId, file.id)}
        existing={stemSet && { count: stemSet._count.stems, filename: stemSet.songFile.filename }}
        canDownload={canDownloadStems(perms)}
      />
    </div>
  );
}
