import { getTranslations, getFormatter } from "next-intl/server";
import { ExternalLink } from "lucide-react";
import { requireServerAdmin } from "@/lib/access";
import { listStoredBackups } from "@/lib/server-backups";
import { getUpdateStatus, repositorySlug } from "@/lib/update-check";
import { Card } from "@/components/ui/card";
import { ReleaseNotes } from "@/components/admin/release-notes";
import { UpdateCheckControls, UpdateSteps } from "@/components/admin/update-panel";

/** Ein Server-Backup aus dieser Zeitspanne gilt als "frisch" fuer das Update. */
const RECENT_BACKUP_MS = 60 * 60 * 1000;

async function findRecentServerBackup(): Promise<string | null> {
  const backups = await listStoredBackups();
  const cutoff = Date.now() - RECENT_BACKUP_MS;
  return backups.find((b) => b.kind === "server" && b.createdAt.getTime() > cutoff)?.name ?? null;
}

export default async function AdminUpdatePage() {
  await requireServerAdmin();
  const t = await getTranslations("admin.update");
  const format = await getFormatter();

  const [status, recentBackup] = await Promise.all([getUpdateStatus(true), findRecentServerBackup()]);
  const newer = status.result?.newer ?? [];
  const latest = newer[0];
  const image = `ghcr.io/${repositorySlug().toLowerCase()}`;
  const fmt = (value: string | Date | null) =>
    value ? format.dateTime(new Date(value), { dateStyle: "medium", timeStyle: "short" }) : "–";

  return (
    <div className="space-y-6">
      <Card className="space-y-4">
        <dl className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-[auto_1fr]">
          <dt className="text-muted">{t("installed")}</dt>
          <dd className="font-medium text-foreground">v{status.currentVersion}</dd>
          <dt className="text-muted">{t("latest")}</dt>
          <dd className="font-medium text-foreground">
            {status.result?.latestVersion ? `v${status.result.latestVersion}` : "–"}
          </dd>
          <dt className="text-muted">{t("lastCheck")}</dt>
          <dd className="text-foreground">{status.checkedAt ? fmt(status.checkedAt) : t("neverChecked")}</dd>
        </dl>

        {status.error && (
          <p className="text-sm text-danger">{t(status.error === "invalid" ? "checkInvalid" : "checkFailed")}</p>
        )}
        {status.result && !latest && <p className="text-sm text-success">{t("upToDate")}</p>}
        {latest && (
          <p className="text-sm font-medium text-foreground">
            {t("updateAvailable", { version: latest.version, count: newer.length })}
          </p>
        )}

        <UpdateCheckControls autoCheckEnabled={status.enabled} />
        <p className="text-xs text-muted">{t("privacy")}</p>
      </Card>

      {latest && (
        <>
          <section className="space-y-3">
            <h2 className="text-lg font-semibold text-foreground">{t("notesTitle")}</h2>
            {newer.map((release, i) => (
              <Card key={release.version} className="p-0">
                <details open={i === 0}>
                  <summary className="flex cursor-pointer flex-wrap items-baseline justify-between gap-2 p-4">
                    <span className="font-medium text-foreground">{release.name}</span>
                    <span className="text-xs text-muted">{fmt(release.publishedAt)}</span>
                  </summary>
                  <div className="space-y-3 border-t border-border p-4">
                    {release.notes ? (
                      <ReleaseNotes markdown={release.notes} />
                    ) : (
                      <p className="text-sm text-muted">{t("noNotes")}</p>
                    )}
                    <a
                      href={release.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-sm text-primary underline"
                    >
                      {t("openOnGitHub")}
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  </div>
                </details>
              </Card>
            ))}
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-semibold text-foreground">{t("howTo")}</h2>
            <UpdateSteps
              targetVersion={latest.version}
              currentVersion={status.currentVersion}
              image={image}
              recentBackup={recentBackup}
            />
          </section>
        </>
      )}
    </div>
  );
}
