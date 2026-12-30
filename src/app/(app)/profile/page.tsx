import { Download } from "lucide-react";
import { getFormatter, getTranslations } from "next-intl/server";
import { requireUser } from "@/lib/access";
import { prisma } from "@/lib/prisma";
import { hasNotificationChannel } from "@/lib/notification-channels";
import { getAppSettings } from "@/lib/server-settings";
import { getPushPublicKey } from "@/lib/push";
import { OwnStemLevelForm } from "@/components/stems/own-stem-level-form";
import { toOwnStemLevel } from "@/lib/stem-roles";
import { AppSetup } from "@/components/app-setup";
import { Card } from "@/components/ui/card";
import { ImageUploadForm } from "@/components/image-upload-form";
import { ChangePasswordForm } from "@/components/change-password-form";
import { NotificationPreferencesForm } from "@/components/notification-preferences-form";
import { DeleteAccountForm } from "@/components/delete-account-form";
import {
  updateAvatarAction,
  removeAvatarAction,
  changePasswordAction,
  updateNotificationPreferencesAction,
  updateOwnStemLevelAction,
} from "./actions";

export default async function ProfilePage({
  searchParams,
}: {
  searchParams: Promise<{ passwordReset?: string }>;
}) {
  const sessionUser = await requireUser();
  const user = await prisma.user.findUniqueOrThrow({ where: { id: sessionUser.id } });
  const { passwordReset } = await searchParams;

  // Nur Bands mit aktivem Kommunikationsmodul - die gespeicherten Einstellungen
  // bleiben beim Abschalten erhalten und tauchen wieder auf, sobald es wieder an ist.
  const memberships = await prisma.membership.findMany({
    where: { userId: sessionUser.id, band: { communicationEnabled: true } },
    include: { band: { select: { id: true, name: true } } },
    orderBy: { createdAt: "asc" },
  });
  const [canNotify, { pwaEnabled }, pushPublicKey, devices, stemBands] = await Promise.all([
    hasNotificationChannel(),
    getAppSettings(),
    getPushPublicKey(),
    prisma.pushSubscription.findMany({
      where: { userId: sessionUser.id },
      select: { id: true, deviceLabel: true, createdAt: true },
      orderBy: { createdAt: "desc" },
    }),
    prisma.membership.count({
      where: { userId: sessionUser.id, band: { mediaPlayerEnabled: true, stemsEnabled: true } },
    }),
  ]);
  const format = await getFormatter();
  const t = await getTranslations("profile.page");

  return (
    <div className="mx-auto max-w-lg">
      <h1 className="text-xl font-semibold text-foreground">{t("title")}</h1>

      {(passwordReset || user.mustChangePassword) && (
        <Card className="mt-4 border-warning/40 bg-warning/10 text-sm text-foreground">
          {t("passwordResetNotice")}
        </Card>
      )}

      <Card className="mt-4">
        <p className="mb-4 text-sm text-muted">{t("avatarLabel")}</p>
        <ImageUploadForm
          action={updateAvatarAction}
          removeAction={removeAvatarAction}
          currentSrc={user.avatarUrl}
          name={user.name}
        />
        <dl className="mt-6 space-y-3 text-sm">
          <div>
            <dt className="text-muted">{t("name")}</dt>
            <dd className="text-foreground">{user.name}</dd>
          </div>
          <div>
            <dt className="text-muted">{t("email")}</dt>
            <dd className="text-foreground">{user.email}</dd>
          </div>
        </dl>
      </Card>

      {(pwaEnabled || pushPublicKey) && (
        <div id="app" className="mt-6 scroll-mt-20">
          <h2 className="text-lg font-semibold text-foreground">{t("appTitle")}</h2>
          <p className="mt-1 text-sm text-muted">{t("appHint")}</p>
          <Card className="mt-4">
            <AppSetup
              installEnabled={pwaEnabled}
              pushPublicKey={pushPublicKey}
              devices={devices.map((d) => ({
                id: d.id,
                label: d.deviceLabel,
                addedAt: format.dateTime(d.createdAt, { dateStyle: "medium" }),
              }))}
            />
          </Card>
        </div>
      )}

      {stemBands > 0 && (
        <div className="mt-6">
          <h2 className="text-lg font-semibold text-foreground">{t("ownStemTitle")}</h2>
          <p className="mt-1 text-sm text-muted">{t("ownStemHint")}</p>
          <Card className="mt-4">
            <OwnStemLevelForm action={updateOwnStemLevelAction} initialLevel={toOwnStemLevel(user.ownStemLevel)} />
          </Card>
        </div>
      )}

      {memberships.length > 0 && (
        <div className="mt-6">
          <h2 className="text-lg font-semibold text-foreground">{t("notificationsTitle")}</h2>
          <p className="mt-1 text-sm text-muted">{t("notificationsHint")}</p>
          {!canNotify && (
            <Card className="mt-4 border-warning/40 bg-warning/10 text-sm text-foreground">
              {t("mailNotConfigured")}
            </Card>
          )}
          {memberships.map((m) => (
            <div key={m.id} className="mt-4">
              <p className="mb-2 text-sm font-medium text-foreground">{m.band.name}</p>
              <Card>
                <NotificationPreferencesForm
                  action={updateNotificationPreferencesAction.bind(null, m.bandId)}
                  initialValues={{
                    notifyOnNewEvent: m.notifyOnNewEvent,
                    notifyOnEventChange: m.notifyOnEventChange,
                    notifyOnSongProposal: m.notifyOnSongProposal,
                    notifyOnNewFile: m.notifyOnNewFile,
                    notifyOnFinanceAllocation: m.notifyOnFinanceAllocation,
                    notifyOnNewPoll: m.notifyOnNewPoll,
                    notifyOnResponseReminder: m.notifyOnResponseReminder,
                  }}
                />
              </Card>
            </div>
          ))}
        </div>
      )}

      <div className="mt-6">
        <h2 className="text-lg font-semibold text-foreground">{t("changePasswordTitle")}</h2>
        <Card className="mt-4">
          <ChangePasswordForm action={changePasswordAction} />
        </Card>
      </div>

      <div className="mt-6">
        <h2 className="text-lg font-semibold text-foreground">{t("dataExportTitle")}</h2>
        <Card className="mt-4">
          <p className="text-sm text-muted">{t("dataExportHint")}</p>
          <a
            href="/api/profile/export"
            download
            className="mt-4 inline-flex items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground shadow-sm transition hover:bg-primary-hover"
          >
            <Download className="h-4 w-4" />
            {t("dataExportButton")}
          </a>
        </Card>
      </div>

      <div className="mt-6">
        <h2 className="text-lg font-semibold text-danger">{t("deleteAccountTitle")}</h2>
        <Card className="mt-4">
          <p className="text-sm text-muted">{t("deleteAccountHint")}</p>
          <div className="mt-4">
            <DeleteAccountForm email={user.email} />
          </div>
        </Card>
      </div>
    </div>
  );
}
