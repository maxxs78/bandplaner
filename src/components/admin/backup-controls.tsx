"use client";

import { useActionState, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { ArchiveRestore, DatabaseBackup, Download, RotateCcw, Trash2, Upload } from "lucide-react";
import { Button, buttonClassName } from "@/components/ui/button";
import { FileDropZone } from "@/components/file-drop-zone";
import { Badge } from "@/components/ui/card";
import { FieldError, Input, Label } from "@/components/ui/input";
import {
  createServerBackupAction,
  deleteBackupAction,
  restoreBandFromStoredAction,
  scheduleServerRestoreAction,
  type BackupFormState,
} from "@/app/(app)/admin/backups/actions";

function StateMessage({ state }: { state: BackupFormState }) {
  if (!state) return null;
  if (state.error) return <FieldError>{state.error}</FieldError>;
  return <p className="text-sm text-success">{state.success}</p>;
}

export function CreateServerBackupButton() {
  const t = useTranslations("admin.backups.serverBackup");
  const [state, setState] = useState<BackupFormState>(undefined);
  const [pending, startTransition] = useTransition();

  return (
    <div className="space-y-2">
      <Button
        type="button"
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            setState(await createServerBackupAction());
          })
        }
      >
        <DatabaseBackup className="h-4 w-4" />
        {pending ? t("creating") : t("create")}
      </Button>
      <StateMessage state={state} />
    </div>
  );
}

/** Upload eines Server-Backups (in die Ablage) oder eines Band-Backups (sofort als neue Band). */
export function UploadBackupForm({ kind }: { kind: "server" | "band" }) {
  const t = useTranslations(kind === "server" ? "admin.backups.upload" : "admin.backups.bandRestore");
  const router = useRouter();
  const [status, setStatus] = useState<"idle" | "uploading">("idle");
  const [state, setState] = useState<BackupFormState>(undefined);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const input = form.elements.namedItem("file") as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;

    setStatus("uploading");
    setState(undefined);
    try {
      const res = await fetch(kind === "server" ? "/api/admin/backups/upload" : "/api/admin/bands/import", {
        method: "POST",
        body: file,
        headers: { "Content-Type": "application/zip" },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setState({ error: data.error ?? t("failed") });
      } else {
        setState({ success: kind === "server" ? t("done", { name: data.name }) : t("done", { name: data.bandName }) });
        form.reset();
        router.refresh();
      }
    } catch {
      setState({ error: t("failed") });
    } finally {
      setStatus("idle");
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      <div>
        <Label htmlFor={`upload-${kind}`}>{t("fileLabel")}</Label>
        <FileDropZone
          id={`upload-${kind}`}
          name="file"
          accept=".zip,application/zip"
          required
          disabled={status === "uploading"}
        />
      </div>
      <StateMessage state={state} />
      <Button type="submit" variant="secondary" disabled={status === "uploading"}>
        <Upload className="h-4 w-4" />
        {status === "uploading" ? t("uploading") : t("submit")}
      </Button>
    </form>
  );
}

export function StoredBackupRow({
  backup,
  restorePending,
}: {
  backup: { name: string; kind: "band" | "server" | "pre-restore"; meta: string };
  restorePending: boolean;
}) {
  const t = useTranslations("admin.backups.stored");
  const [panel, setPanel] = useState<"none" | "restore" | "delete">("none");
  const [state, setState] = useState<BackupFormState>(undefined);
  const [pending, startTransition] = useTransition();

  const run = (fn: () => Promise<BackupFormState>) =>
    startTransition(async () => {
      setState(await fn());
      setPanel("none");
    });

  return (
    <div className="space-y-3 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate font-mono text-sm text-foreground">{backup.name}</p>
          <div className="mt-1 flex items-center gap-2">
            <Badge>{t(`kinds.${backup.kind}`)}</Badge>
            <span className="text-xs text-muted">{backup.meta}</span>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <a
            href={`/api/admin/backups/${encodeURIComponent(backup.name)}`}
            download
            className={buttonClassName("secondary", "sm")}
          >
            <Download className="h-4 w-4" />
            {t("download")}
          </a>
          {backup.kind === "band" ? (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={pending}
              onClick={() => setPanel(panel === "restore" ? "none" : "restore")}
            >
              <ArchiveRestore className="h-4 w-4" />
              {t("restoreBand")}
            </Button>
          ) : (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={pending || restorePending}
              onClick={() => setPanel(panel === "restore" ? "none" : "restore")}
            >
              <RotateCcw className="h-4 w-4" />
              {t("restoreServer")}
            </Button>
          )}
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={pending}
            onClick={() => setPanel(panel === "delete" ? "none" : "delete")}
            aria-label={t("delete")}
            title={t("delete")}
          >
            <Trash2 className="h-4 w-4 text-danger" />
          </Button>
        </div>
      </div>

      {panel === "restore" && backup.kind === "band" && (
        <div className="space-y-2 rounded-lg border border-border p-3 text-sm">
          <p className="text-foreground">{t("restoreBandConfirm")}</p>
          <div className="flex gap-2">
            <Button size="sm" disabled={pending} onClick={() => run(() => restoreBandFromStoredAction(backup.name))}>
              {pending ? t("working") : t("restoreBand")}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setPanel("none")}>
              {t("cancel")}
            </Button>
          </div>
        </div>
      )}

      {panel === "restore" && backup.kind !== "band" && (
        <ServerRestorePanel name={backup.name} onDone={() => setPanel("none")} />
      )}

      {panel === "delete" && (
        <div className="space-y-2 rounded-lg border border-danger/40 bg-danger/5 p-3 text-sm">
          <p className="text-foreground">{t("deleteConfirm", { name: backup.name })}</p>
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="danger"
              disabled={pending}
              onClick={() => run(() => deleteBackupAction(backup.name))}
            >
              {pending ? t("working") : t("delete")}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setPanel("none")}>
              {t("cancel")}
            </Button>
          </div>
        </div>
      )}

      <StateMessage state={state} />
    </div>
  );
}

function ServerRestorePanel({ name, onDone }: { name: string; onDone: () => void }) {
  const t = useTranslations("admin.backups.serverRestore");
  const [state, formAction, pending] = useActionState<BackupFormState, FormData>(
    scheduleServerRestoreAction.bind(null, name),
    undefined
  );
  const [understood, setUnderstood] = useState(false);

  if (state?.success) {
    return <p className="rounded-lg border border-border p-3 text-sm text-success">{state.success}</p>;
  }

  return (
    <form action={formAction} className="space-y-3 rounded-lg border border-danger/40 bg-danger/5 p-3 text-sm">
      <p className="font-medium text-foreground">{t("title")}</p>
      <p className="text-muted">{t("warning")}</p>
      <div>
        <Label htmlFor={`restore-pw-${name}`}>{t("password")}</Label>
        <Input id={`restore-pw-${name}`} name="password" type="password" autoComplete="current-password" required />
      </div>
      <label className="flex items-start gap-2 text-foreground">
        <input
          type="checkbox"
          checked={understood}
          onChange={(e) => setUnderstood(e.target.checked)}
          className="mt-0.5 h-4 w-4 accent-primary"
        />
        {t("understood")}
      </label>
      <FieldError>{state?.error}</FieldError>
      <div className="flex gap-2">
        <Button type="submit" size="sm" variant="danger" disabled={pending || !understood}>
          <RotateCcw className="h-4 w-4" />
          {pending ? t("scheduling") : t("confirm")}
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={onDone}>
          {t("cancel")}
        </Button>
      </div>
    </form>
  );
}
