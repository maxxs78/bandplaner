"use client";

import { useActionState, useState } from "react";
import { Download, Mail, Send, ShieldAlert, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button, buttonClassName } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { FieldError, Input, Label, Textarea } from "@/components/ui/input";
import {
  deleteBandAction,
  sendMessageToBandAdminsAction,
  type BandAdminFormState,
} from "@/app/(app)/admin/bands/actions";

type BandInfo = {
  id: string;
  name: string;
  meta: string;
  admins: { id: string; name: string; email: string }[];
};

export function AdminBandRow({ band, mailConfigured }: { band: BandInfo; mailConfigured: boolean }) {
  const t = useTranslations("admin.bands");
  const [panel, setPanel] = useState<"none" | "message" | "delete">("none");
  const toggle = (p: "message" | "delete") => setPanel((cur) => (cur === p ? "none" : p));

  return (
    <Card className="space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-medium text-foreground">{band.name}</p>
          <p className="mt-0.5 text-xs text-muted">{band.meta}</p>
          <div className="mt-2 text-sm">
            <span className="text-xs font-medium text-foreground">{t("admins")}</span>
            {band.admins.length === 0 ? (
              <p className="text-sm text-warning">{t("noAdmins")}</p>
            ) : (
              <ul className="mt-0.5 space-y-0.5">
                {band.admins.map((a) => (
                  <li key={a.id} className="text-sm text-foreground">
                    {a.name} <span className="text-muted">· {a.email}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <a href={`/api/admin/bands/${band.id}/backup`} download className={buttonClassName("secondary", "sm")}>
            <Download className="h-4 w-4" />
            {t("backup")}
          </a>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => toggle("message")}
            disabled={band.admins.length === 0}
          >
            <Mail className="h-4 w-4" />
            {t("message.open")}
          </Button>
          <Button type="button" variant="danger" size="sm" onClick={() => toggle("delete")}>
            <Trash2 className="h-4 w-4" />
            {t("delete.open")}
          </Button>
        </div>
      </div>

      {panel === "message" && (
        <MessagePanel bandId={band.id} mailConfigured={mailConfigured} onDone={() => setPanel("none")} />
      )}
      {panel === "delete" && <DeletePanel band={band} onCancel={() => setPanel("none")} />}
    </Card>
  );
}

function MessagePanel({
  bandId,
  mailConfigured,
  onDone,
}: {
  bandId: string;
  mailConfigured: boolean;
  onDone: () => void;
}) {
  const t = useTranslations("admin.bands.message");
  const [state, formAction, pending] = useActionState<BandAdminFormState, FormData>(
    sendMessageToBandAdminsAction.bind(null, bandId),
    undefined
  );

  if (!mailConfigured) {
    return <p className="rounded-lg border border-border p-3 text-sm text-muted">{t("mailNotConfigured")}</p>;
  }

  if (state?.success) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border p-3">
        <p className="text-sm text-success">{state.success}</p>
        <Button type="button" variant="ghost" size="sm" onClick={onDone}>
          {t("close")}
        </Button>
      </div>
    );
  }

  return (
    <form action={formAction} className="space-y-3 rounded-lg border border-border p-3">
      <p className="text-xs text-muted">{t("hint")}</p>
      <div>
        <Label htmlFor={`subject-${bandId}`}>{t("subject")}</Label>
        <Input id={`subject-${bandId}`} name="subject" maxLength={200} required />
      </div>
      <div>
        <Label htmlFor={`message-${bandId}`}>{t("body")}</Label>
        <Textarea id={`message-${bandId}`} name="message" rows={5} maxLength={5000} required />
      </div>
      <FieldError>{state?.error}</FieldError>
      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={pending}>
          <Send className="h-4 w-4" />
          {pending ? t("sending") : t("send")}
        </Button>
        <Button type="button" variant="ghost" size="sm" onClick={onDone}>
          {t("cancel")}
        </Button>
      </div>
    </form>
  );
}

function DeletePanel({ band, onCancel }: { band: BandInfo; onCancel: () => void }) {
  const t = useTranslations("admin.bands.delete");
  const [state, formAction, pending] = useActionState<BandAdminFormState, FormData>(
    deleteBandAction.bind(null, band.id),
    undefined
  );
  const [confirmName, setConfirmName] = useState("");
  const [understood, setUnderstood] = useState(false);
  const nameMatches = confirmName.trim() === band.name.trim();

  if (state?.success) {
    return <p className="rounded-lg border border-border p-3 text-sm text-success">{state.success}</p>;
  }

  return (
    <form action={formAction} className="space-y-3 rounded-lg border border-danger/40 bg-danger/5 p-3">
      <div className="flex items-start gap-2">
        <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-danger" />
        <div className="space-y-1 text-sm text-foreground">
          <p className="font-medium">{t("title", { name: band.name })}</p>
          <p className="text-muted">{t("warning")}</p>
        </div>
      </div>

      <div className="rounded-lg border border-border bg-surface p-3 text-sm">
        <p className="font-medium text-foreground">{t("step1")}</p>
        <p className="mt-0.5 text-xs text-muted">{t("step1Hint")}</p>
        <a
          href={`/api/admin/bands/${band.id}/backup`}
          download
          className={buttonClassName("secondary", "sm", "mt-2")}
        >
          <Download className="h-4 w-4" />
          {t("downloadBackup")}
        </a>
      </div>

      <div>
        <Label htmlFor={`confirm-${band.id}`}>{t("step2", { name: band.name })}</Label>
        <Input
          id={`confirm-${band.id}`}
          name="confirmName"
          value={confirmName}
          onChange={(e) => setConfirmName(e.target.value)}
          autoComplete="off"
          required
        />
      </div>
      <div>
        <Label htmlFor={`password-${band.id}`}>{t("step3")}</Label>
        <Input id={`password-${band.id}`} name="password" type="password" autoComplete="current-password" required />
      </div>
      <label className="flex items-start gap-2 text-sm text-foreground">
        <input
          type="checkbox"
          checked={understood}
          onChange={(e) => setUnderstood(e.target.checked)}
          className="mt-0.5 h-4 w-4 accent-primary"
        />
        {t("understood")}
      </label>

      <FieldError>{state?.error}</FieldError>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant="danger" size="sm" disabled={pending || !nameMatches || !understood}>
          <Trash2 className="h-4 w-4" />
          {pending ? t("deleting") : t("confirm")}
        </Button>
        <Button type="button" variant="ghost" size="sm" onClick={onCancel} disabled={pending}>
          {t("cancel")}
        </Button>
      </div>
    </form>
  );
}
