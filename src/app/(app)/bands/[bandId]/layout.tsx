import Link from "next/link";
import { Settings } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { requireMembership, canManageBand, canManageContent } from "@/lib/access";
import { prisma } from "@/lib/prisma";
import { getEnabledFeatures } from "@/lib/features";
import { hasAnsweredAll } from "@/lib/date-polls";
import { BandNav } from "@/components/band-nav";
import { BandSwitcher } from "@/components/band-switcher";
import { Avatar } from "@/components/avatar";
import { Button } from "@/components/ui/button";

export default async function BandLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ bandId: string }>;
}) {
  const { bandId } = await params;
  const { user, membership } = await requireMembership(bandId);

  const memberships = await prisma.membership.findMany({
    where: { userId: user.id },
    include: { band: true },
    orderBy: { createdAt: "asc" },
  });

  const isAdmin = canManageBand(membership.role);
  const features = getEnabledFeatures(membership.band);
  const t = await getTranslations("bandNav");

  let hasUnreadChat = false;
  if (features.chat) {
    const [marker, latestMessage, unreadDmCount] = await Promise.all([
      prisma.chatReadMarker.findUnique({
        where: { bandId_userId: { bandId, userId: user.id } },
        select: { lastReadAt: true },
      }),
      prisma.chatMessage.findFirst({
        where: { bandId },
        orderBy: { createdAt: "desc" },
        select: { createdAt: true },
      }),
      prisma.directMessage.count({ where: { bandId, recipientId: user.id, readAt: null } }),
    ]);
    const hasUnreadGroupChat =
      latestMessage != null && (!marker || latestMessage.createdAt > marker.lastReadAt);
    hasUnreadChat = hasUnreadGroupChat || unreadDmCount > 0;
  }

  // Unbeantwortete Terminumfragen -> Hinweispunkt am Kalender-Tab (analog Chat-Ungelesen-Punkt).
  let hasPendingPoll = false;
  if (features.datePolls) {
    const openPolls = await prisma.datePoll.findMany({
      where: { bandId, status: "OPEN" },
      select: { options: { select: { votes: { where: { userId: user.id }, select: { userId: true } } } } },
    });
    hasPendingPoll = openPolls.some((p) => !hasAnsweredAll(p.options, user.id));
  }

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href={`/bands/${bandId}/members`}
          className="flex items-center gap-3 rounded-lg transition hover:opacity-80"
          title={isAdmin ? t("editTitle") : t("viewTitle")}
        >
          <Avatar src={membership.band.imageUrl} name={membership.band.name} size="lg" />
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-muted">
              {t("bandLabel")}
            </p>
            <h1 className="text-2xl font-semibold text-foreground">
              {membership.band.name}
            </h1>
          </div>
        </Link>
        <div className="flex items-center gap-2">
          <BandSwitcher
            bands={memberships.map((m) => m.band)}
            currentBandId={bandId}
          />
          {isAdmin && (
            <Link href={`/bands/${bandId}/settings`} title={t("settingsTitle")}>
              <Button variant="secondary" size="sm">
                <Settings className="h-4 w-4" />
              </Button>
            </Link>
          )}
        </div>
      </div>

      <div className="mt-6">
        <BandNav
          bandId={bandId}
          showEquipment={features.equipment}
          showFinance={features.finance && canManageContent(membership.role)}
          showLocations={features.locations}
          showChat={features.chat}
          hasUnreadChat={hasUnreadChat}
          hasPendingPoll={hasPendingPoll}
        />
      </div>

      <div className="mt-6">{children}</div>
    </div>
  );
}
