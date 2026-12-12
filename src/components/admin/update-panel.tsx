"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { CheckCircle2, DatabaseBackup, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { createServerBackupAction } from "@/app/(app)/admin/backups/actions";
import {
  checkForUpdatesAction,
  saveUpdateCheckSettingAction,
  type UpdateFormState,
} from "@/app/(app)/admin/update/actions";

function Message({ state }: { state: UpdateFormState }) {
  if (!state) return null;
  return state.error ? (
    <p className="text-sm text-danger">{state.error}</p>
  ) : (
    <p className="text-sm text-success">{state.success}</p>
  );
}

/** "Jetzt pruefen" und der Schalter fuer die automatische Pruefung. */
export function UpdateCheckControls({ autoCheckEnabled }: { autoCheckEnabled: boolean }) {
  const t = useTranslations("admin.update");
  const router = useRouter();
  const [state, setState] = useState<UpdateFormState>(undefined);
  const [enabled, setEnabled] = useState(autoCheckEnabled);
  const [pending, startTransition] = useTransition();

  return (
    <div className="space-y-3">
      <Button
        type="button"
        variant="secondary"
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            setState(await checkForUpdatesAction());
            router.refresh();
          })
        }
      >
        <RefreshCw className={pending ? "h-4 w-4 animate-spin" : "h-4 w-4"} />
        {pending ? t("checking") : t("checkNow")}
      </Button>
      <label className="flex cursor-pointer items-start gap-2 text-sm text-foreground">
        <input
          type="checkbox"
          checked={enabled}
          disabled={pending}
          onChange={(e) => {
            const value = e.target.checked;
            setEnabled(value);
            startTransition(async () => {
              setState(await saveUpdateCheckSettingAction(value));
            });
          }}
          className="mt-0.5 h-4 w-4 rounded border-border accent-primary"
        />
        <span>
          {t("autoCheck")}
          <span className="block text-xs text-muted">{t("autoCheckHint")}</span>
        </span>
      </label>
      <Message state={state} />
    </div>
  );
}

/**
 * Schritt 1: Backup (empfohlen, ueberspringen nur mit Bestaetigung).
 * Schritt 2: Anleitung - erscheint erst nach Schritt 1.
 */
export function UpdateSteps({
  targetVersion,
  currentVersion,
  image,
  recentBackup,
}: {
  targetVersion: string;
  currentVersion: string;
  image: string;
  /** Name eines Server-Backups der letzten Stunde, falls vorhanden. */
  recentBackup: string | null;
}) {
  const t = useTranslations("admin.update");
  const router = useRouter();
  const [backupName, setBackupName] = useState<string | null>(recentBackup);
  const [skipConfirmed, setSkipConfirmed] = useState(false);
  const [state, setState] = useState<UpdateFormState>(undefined);
  const [pending, startTransition] = useTransition();
  const ready = Boolean(backupName) || skipConfirmed;

  return (
    <div className="space-y-4">
      <Card className="space-y-3">
        <h3 className="font-semibold text-foreground">{t("step1.title")}</h3>
        <p className="text-sm text-muted">{t("step1.hint")}</p>
        {backupName ? (
          <p className="flex items-center gap-2 text-sm text-success">
            <CheckCircle2 className="h-4 w-4" />
            {t("step1.done", { name: backupName })}
          </p>
        ) : (
          <>
            <Button
              type="button"
              disabled={pending}
              onClick={() =>
                startTransition(async () => {
                  const result = await createServerBackupAction();
                  setState(result?.error ? result : undefined);
                  if (result && !result.error) {
                    setBackupName(result.name ?? t("step1.created"));
                    router.refresh();
                  }
                })
              }
            >
              <DatabaseBackup className="h-4 w-4" />
              {pending ? t("step1.creating") : t("step1.create")}
            </Button>
            <Message state={state} />
            <label className="flex cursor-pointer items-start gap-2 text-sm text-foreground">
              <input
                type="checkbox"
                checked={skipConfirmed}
                onChange={(e) => setSkipConfirmed(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-border accent-primary"
              />
              <span>{t("step1.skip")}</span>
            </label>
          </>
        )}
      </Card>

      <Card className={ready ? "space-y-3" : "space-y-3 opacity-60"}>
        <h3 className="font-semibold text-foreground">{t("step2.title", { version: targetVersion })}</h3>
        {!ready ? (
          <p className="text-sm text-muted">{t("step2.locked")}</p>
        ) : (
          <>
            <p className="text-sm text-muted">{t("step2.hint")}</p>
            <pre className="overflow-x-auto rounded bg-surface-muted p-3 font-mono text-xs text-foreground">
              {"docker compose pull\ndocker compose up -d"}
            </pre>
            <ul className="list-disc space-y-1 pl-5 text-sm text-muted">
              <li>{t("step2.pinned", { image, version: targetVersion })}</li>
              <li>{t("step2.migrations")}</li>
              <li>{t("step2.rollback", { image, version: currentVersion })}</li>
            </ul>
          </>
        )}
      </Card>
    </div>
  );
}
