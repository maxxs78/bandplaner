import { getTranslations, getFormatter } from "next-intl/server";
import { requireMembership, canManageBand } from "@/lib/access";
import { prisma } from "@/lib/prisma";
import Link from "next/link";
import { Smartphone } from "lucide-react";
import { getAppSettings } from "@/lib/server-settings";
import { buttonClassName } from "@/components/ui/button";
import { Card, Badge } from "@/components/ui/card";
import { Avatar } from "@/components/avatar";
import { ImageUploadForm } from "@/components/image-upload-form";
import { BandProfileForm } from "@/components/band-profile-form";
import { InviteForm } from "@/components/invite-form";
import { MemberRowActions } from "@/components/member-row-actions";
import { WhatsAppShareButton } from "@/components/whatsapp-share-button";
import { appUrl } from "@/lib/app-url";
import { RevokeInvitationButton } from "@/components/revoke-invitation-button";
import {
  updateBandImageAction,
  removeBandImageAction,
  updateBandProfileAction,
} from "./actions";

export default async function MembersPage({
  params,
}: {
  params: Promise<{ bandId: string }>;
}) {
  const { bandId } = await params;
  const { user, membership } = await requireMembership(bandId);
  const isAdmin = canManageBand(membership.role);
  const t = await getTranslations("bandMembers");
  const tRoles = await getTranslations("dashboard.roles");
  const format = await getFormatter();
  const roleLabels: Record<string, string> = {
    ADMIN: tRoles("ADMIN"),
    FINANCE_ADMIN: tRoles("FINANCE_ADMIN"),
    MEMBER: tRoles("MEMBER"),
    GUEST: tRoles("GUEST"),
  };

  const { pwaEnabled, pushEnabled } = await getAppSettings();
  const [members, invitations] = await Promise.all([
    prisma.membership.findMany({
      where: { bandId },
      include: { user: true },
      orderBy: { createdAt: "asc" },
    }),
    isAdmin
      ? prisma.invitation.findMany({
          where: { bandId, acceptedAt: null },
          orderBy: { createdAt: "desc" },
        })
      : Promise.resolve([]),
  ]);

  const now = new Date();
  const inviteUrl = (token: string) => appUrl(`/invite/${token}`);
  const defaultGuestUntil = membership.band.defaultGuestAccessDays
    ? new Date(now.getTime() + membership.band.defaultGuestAccessDays * 24 * 60 * 60 * 1000)
        .toISOString()
        .slice(0, 10)
    : undefined;

  return (
    <div className="space-y-8">
      {isAdmin && (
        <div>
          <h2 className="font-semibold text-foreground">{t("profileTitle")}</h2>
          <Card className="mt-3">
            <ImageUploadForm
              action={updateBandImageAction.bind(null, bandId)}
              removeAction={removeBandImageAction.bind(null, bandId)}
              currentSrc={membership.band.imageUrl}
              name={membership.band.name}
              size="lg"
            />
            <div className="mt-6 border-t border-border pt-4">
              <BandProfileForm
                action={updateBandProfileAction.bind(null, bandId)}
                defaultValues={membership.band}
              />
            </div>
          </Card>
        </div>
      )}

      <div>
        <h2 className="font-semibold text-foreground">{t("membersTitle")}</h2>
        <div className="mt-3 space-y-2">
          {members.map((m) => (
            <Card key={m.id} className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <Avatar src={m.user.avatarUrl} name={m.user.name} size="sm" />
                <div>
                  <p className="font-medium text-foreground">{m.user.name}</p>
                  <p className="text-sm text-muted">{m.user.email}</p>
                  {m.userId === user.id && (pwaEnabled || pushEnabled) && (
                    <Link href="/profile#app" className={buttonClassName("secondary", "sm", "mt-2 whitespace-nowrap")}>
                      <Smartphone className="h-4 w-4" />
                      {t("appSetup")}
                    </Link>
                  )}
                </div>
              </div>
              {isAdmin ? (
                <MemberRowActions
                  bandId={bandId}
                  membershipId={m.id}
                  role={m.role}
                  guestUntil={m.guestUntil ? m.guestUntil.toISOString() : null}
                  isSelf={m.userId === user.id}
                />
              ) : (
                <Badge variant="accent">
                  {roleLabels[m.role]}
                  {m.role === "GUEST" && m.guestUntil
                    ? t("guestUntilSuffix", { date: format.dateTime(m.guestUntil, { dateStyle: "medium" }) })
                    : ""}
                </Badge>
              )}
            </Card>
          ))}
        </div>
      </div>

      {isAdmin && (
        <div>
          <h2 className="font-semibold text-foreground">{t("inviteTitle")}</h2>
          <Card className="mt-3">
            <InviteForm bandId={bandId} defaultGuestUntil={defaultGuestUntil} />
          </Card>
        </div>
      )}

      {isAdmin && invitations.length > 0 && (
        <div>
          <h2 className="font-semibold text-foreground">{t("openInvitationsTitle")}</h2>
          <div className="mt-3 space-y-2">
            {invitations.map((inv) => (
              <Card key={inv.id}>
                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-medium text-foreground">{inv.email}</p>
                    <p className="text-sm text-muted">
                      {t("invitationRole", {
                        role: roleLabels[inv.role],
                        date: format.dateTime(inv.expiresAt, { dateStyle: "medium" }),
                      })}
                    </p>
                  </div>
                  <RevokeInvitationButton bandId={bandId} invitationId={inv.id} />
                </div>
                <p className="mt-2 truncate rounded-md bg-surface-muted px-2 py-1.5 font-mono text-xs text-muted">
                  {inviteUrl(inv.token)}
                </p>
                {inv.expiresAt > now && (
                  <div className="mt-3">
                    <WhatsAppShareButton
                      label={t("inviteShareLabel")}
                      text={t("inviteShareText", {
                        band: membership.band.name,
                        email: inv.email,
                        url: inviteUrl(inv.token),
                        date: format.dateTime(inv.expiresAt, { dateStyle: "medium" }),
                      })}
                    />
                  </div>
                )}
              </Card>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
