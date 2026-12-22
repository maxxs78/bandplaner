import Link from "next/link";
import { Plus } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { requireMembership } from "@/lib/access";
import { prisma } from "@/lib/prisma";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { getEnabledFeatures } from "@/lib/features";
import { StageMetronomeLink } from "@/components/stage-metronome-link";

export default async function SetlistsPage({
  params,
}: {
  params: Promise<{ bandId: string }>;
}) {
  const { bandId } = await params;
  const { can, membership } = await requireMembership(bandId);
  const features = getEnabledFeatures(membership.band);
  const canCreate = can("setlists", "EDIT");
  const t = await getTranslations("setlists");

  const setlists = await prisma.setlist.findMany({
    where: { bandId },
    include: { events: true, _count: { select: { items: true } } },
    orderBy: { createdAt: "desc" },
  });

  return (
    <div>
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold text-foreground">{t("title")}</h1>
        {canCreate && (
          <Link href={`/bands/${bandId}/setlists/new`}>
            <Button size="sm">
              <Plus className="h-4 w-4" />
              {t("newButton")}
            </Button>
          </Link>
        )}
      </div>

      <div className="mt-4 space-y-2">
        {setlists.length === 0 && <Card className="text-sm text-muted">{t("noSetlists")}</Card>}
        {setlists.map((s) => (
          // Der Setlist-Link ueberspannt die ganze Karte; das Metronom liegt darueber.
          <Card
            key={s.id}
            className="relative flex flex-wrap items-center justify-between gap-2 transition hover:border-primary"
          >
            <div className="min-w-0">
              <Link
                href={`/bands/${bandId}/setlists/${s.id}`}
                className="font-medium text-foreground after:absolute after:inset-0"
              >
                {s.name}
              </Link>
              <p className="text-sm text-muted">
                {t("songCount", { count: s._count.items })}
                {s.events.length > 0 ? t("linkedWith", { title: s.events.map((e) => e.title).join(", ") }) : ""}
              </p>
            </div>
            {features.metronome && s._count.items > 0 && (
              <StageMetronomeLink href={`/stage/setlists/${s.id}`} className="relative" />
            )}
          </Card>
        ))}
      </div>
    </div>
  );
}
