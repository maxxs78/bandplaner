import { getTranslations, getFormatter } from "next-intl/server";
import { requireServerAdmin } from "@/lib/access";
import { listStoredBackups } from "@/lib/server-backups";
import { getLastRestore, getPendingRestore } from "@/lib/server-backup";
import { formatBytes } from "@/lib/format-bytes";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  CreateServerBackupButton,
  StoredBackupRow,
  UploadBackupForm,
} from "@/components/admin/backup-controls";
import { cancelPendingRestoreAction, dismissLastRestoreAction } from "./actions";

export default async function AdminBackupsPage() {
  await requireServerAdmin();
  const t = await getTranslations("admin.backups");
  const format = await getFormatter();

  const [backups, pending, lastRestore] = await Promise.all([
    listStoredBackups(),
    getPendingRestore(),
    getLastRestore(),
  ]);

  const fmtDate = (value: string | Date) =>
    value ? format.dateTime(new Date(value), { dateStyle: "medium", timeStyle: "short" }) : "–";

  return (
    <div className="space-y-8">
      {pending && (
        <Card className="space-y-2 border-warning/40 bg-warning/10 text-sm text-foreground">
          <p className="font-medium">{t("pending.title")}</p>
          <p>
            {t("pending.details", {
              source: pending.source,
              date: fmtDate(pending.backupCreatedAt),
              by: pending.requestedBy,
            })}
          </p>
          <p className="text-muted">{t("pending.restartHint")}</p>
          <form action={cancelPendingRestoreAction}>
            <Button type="submit" variant="secondary" size="sm">
              {t("pending.cancel")}
            </Button>
          </form>
        </Card>
      )}

      {lastRestore && (
        <Card
          className={
            lastRestore.status === "ok"
              ? "space-y-2 border-success/40 bg-success/10 text-sm text-foreground"
              : "space-y-2 border-danger/40 bg-danger/10 text-sm text-foreground"
          }
        >
          <p className="font-medium">
            {lastRestore.status === "ok" ? t("lastRestore.ok") : t("lastRestore.error")}
          </p>
          <p>
            {t("lastRestore.details", {
              source: lastRestore.source ?? "–",
              date: fmtDate(lastRestore.finishedAt),
            })}
          </p>
          {lastRestore.error && <p className="font-mono text-xs">{lastRestore.error}</p>}
          {lastRestore.safetyBackup && (
            <p className="text-muted">{t("lastRestore.safety", { name: lastRestore.safetyBackup })}</p>
          )}
          <form action={dismissLastRestoreAction}>
            <Button type="submit" variant="ghost" size="sm">
              {t("lastRestore.dismiss")}
            </Button>
          </form>
        </Card>
      )}

      <section className="space-y-3">
        <div>
          <h2 className="text-lg font-semibold text-foreground">{t("serverBackup.title")}</h2>
          <p className="mt-1 text-sm text-muted">{t("serverBackup.hint")}</p>
        </div>
        <Card className="space-y-4">
          <CreateServerBackupButton />
          <div className="border-t border-border pt-4">
            <UploadBackupForm kind="server" />
          </div>
        </Card>
      </section>

      <section className="space-y-3">
        <div>
          <h2 className="text-lg font-semibold text-foreground">{t("bandRestore.title")}</h2>
          <p className="mt-1 text-sm text-muted">{t("bandRestore.hint")}</p>
        </div>
        <Card>
          <UploadBackupForm kind="band" />
        </Card>
      </section>

      <section className="space-y-3">
        <div>
          <h2 className="text-lg font-semibold text-foreground">
            {t("stored.title", { count: backups.length })}
          </h2>
          <p className="mt-1 text-sm text-muted">{t("stored.hint")}</p>
        </div>
        {backups.length === 0 ? (
          <Card className="text-sm text-muted">{t("stored.empty")}</Card>
        ) : (
          <Card className="divide-y divide-border p-0">
            {backups.map((b) => (
              <StoredBackupRow
                key={b.name}
                backup={{
                  name: b.name,
                  kind: b.kind,
                  meta: `${formatBytes(b.size)} · ${fmtDate(b.createdAt)}`,
                }}
                restorePending={pending !== null}
              />
            ))}
          </Card>
        )}
      </section>
    </div>
  );
}
