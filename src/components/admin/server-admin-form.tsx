"use client";

import { useActionState, useRef, useState, startTransition } from "react";
import { Save } from "lucide-react";
import { useTranslations } from "next-intl";
import { SoundPackCard } from "@/components/admin/sound-pack-card";
import { StemModelToggles } from "@/components/stems/stem-model-toggles";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { FieldError, Input, Label } from "@/components/ui/input";
import { ToggleRow } from "@/components/ui/toggle-row";
import type { AdminFormState } from "@/app/(app)/admin/actions";
import type { SoundPackStatus } from "@/lib/sound-pack";
import type { StemModelFlags } from "@/lib/stem-models";

type Policy = "ALL" | "SELECTED" | "ADMINS_ONLY";

export type AdminUserRow = {
  id: string;
  name: string;
  email: string;
  meta: string;
  isSelf: boolean;
  isServerAdmin: boolean;
  canCreateBands: boolean;
};

type AppSwitches = { pwaEnabled: boolean; pushEnabled: boolean };

type Permissions = Record<string, { isServerAdmin: boolean; canCreateBands: boolean }>;

const POLICY_OPTIONS: Policy[] = ["ADMINS_ONLY", "SELECTED", "ALL"];

function toPermissions(users: AdminUserRow[]): Permissions {
  return Object.fromEntries(
    users.map((u) => [u.id, { isServerAdmin: u.isServerAdmin, canCreateBands: u.canCreateBands }])
  );
}

/**
 * Ein einziges Formular fuer den ganzen Admin-Bereich mit einem zentralen
 * Speichern-Button. Absenden bewusst per onSubmit + startTransition statt
 * <form action>: React 19 setzt ein <form action>-Formular nach dem Absenden
 * automatisch zurueck, wodurch die (gesteuerten) Radio-Buttons ihre Auswahl
 * verloren und optisch auf den letzten Eintrag zuruecksprangen.
 */
export function ServerAdminForm({
  action,
  initialPolicy,
  initialQuotaGb,
  quotaRange,
  initialApp,
  initialModels,
  soundPack,
  users,
}: {
  action: (prevState: AdminFormState, formData: FormData) => Promise<AdminFormState>;
  initialPolicy: Policy;
  initialQuotaGb: number;
  quotaRange: { min: number; max: number };
  initialApp: AppSwitches;
  initialModels: StemModelFlags;
  soundPack: SoundPackStatus;
  users: AdminUserRow[];
}) {
  const t = useTranslations("admin");
  const tModels = useTranslations("stems.modelSwitches");

  const [policy, setPolicy] = useState<Policy>(initialPolicy);
  // Als Text, damit das Feld beim Tippen auch leer sein darf.
  const [quotaGb, setQuotaGb] = useState(String(initialQuotaGb));
  const [app, setApp] = useState<AppSwitches>(initialApp);
  const [models, setModels] = useState<StemModelFlags>(initialModels);
  const [permissions, setPermissions] = useState<Permissions>(() => toPermissions(users));
  // Zuletzt erfolgreich gespeicherter Stand - Grundlage fuer "ungespeicherte Aenderungen".
  const [saved, setSaved] = useState({
    policy: initialPolicy,
    quotaGb: String(initialQuotaGb),
    app: initialApp,
    models: initialModels,
    permissions: toPermissions(users),
  });
  const submitted = useRef(saved);

  const [state, formAction, pending] = useActionState(
    async (prev: AdminFormState, formData: FormData) => {
      const result = await action(prev, formData);
      if (result?.success) setSaved(submitted.current);
      return result;
    },
    undefined
  );

  const dirty =
    policy !== saved.policy ||
    quotaGb !== saved.quotaGb ||
    app.pwaEnabled !== saved.app.pwaEnabled ||
    app.pushEnabled !== saved.app.pushEnabled ||
    models.stemModel4Enabled !== saved.models.stemModel4Enabled ||
    models.stemModel6Enabled !== saved.models.stemModel6Enabled ||
    users.some(
      (u) =>
        permissions[u.id]?.isServerAdmin !== saved.permissions[u.id]?.isServerAdmin ||
        permissions[u.id]?.canCreateBands !== saved.permissions[u.id]?.canCreateBands
    );

  function toggle(userId: string, field: "isServerAdmin" | "canCreateBands", value: boolean) {
    setPermissions((prev) => ({ ...prev, [userId]: { ...prev[userId], [field]: value } }));
  }

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    submitted.current = { policy, quotaGb, app, models, permissions };
    startTransition(() => {
      formAction(formData);
    });
  }

  const showError = Boolean(state?.error) && !pending;

  return (
    <form onSubmit={handleSubmit} className="space-y-8 pb-24">
      <section>
        <h2 className="text-lg font-semibold text-foreground">{t("bandCreation.title")}</h2>
        <p className="mt-1 text-sm text-muted">{t("bandCreation.hint")}</p>
        <Card className="mt-4 space-y-3">
          {POLICY_OPTIONS.map((option) => (
            <label
              key={option}
              className="flex cursor-pointer items-start gap-3 rounded-lg border border-border p-3 hover:border-primary"
            >
              <input
                type="radio"
                name="bandCreationPolicy"
                value={option}
                checked={policy === option}
                onChange={() => setPolicy(option)}
                className="mt-0.5 h-4 w-4 shrink-0 accent-primary"
              />
              <div>
                <p className="text-sm font-medium text-foreground">
                  {t(`bandCreation.policies.${option}.label`)}
                </p>
                <p className="mt-0.5 text-xs text-muted">
                  {t(`bandCreation.policies.${option}.description`)}
                </p>
              </div>
            </label>
          ))}
        </Card>
      </section>

      <section>
        <h2 className="text-lg font-semibold text-foreground">{t("storage.title")}</h2>
        <p className="mt-1 text-sm text-muted">{t("storage.hint")}</p>
        <Card className="mt-4">
          <Label htmlFor="bandStorageQuotaGb">{t("storage.label")}</Label>
          <div className="flex items-center gap-2">
            <Input
              id="bandStorageQuotaGb"
              name="bandStorageQuotaGb"
              type="number"
              inputMode="numeric"
              min={quotaRange.min}
              max={quotaRange.max}
              step={1}
              required
              value={quotaGb}
              onChange={(e) => setQuotaGb(e.target.value)}
              className="max-w-28"
            />
            <span className="text-sm text-muted">GB</span>
          </div>
          <p className="mt-2 text-xs text-muted">{t("storage.lowerHint")}</p>
        </Card>
      </section>

      <SoundPackCard initial={soundPack} />

      <section>
        <h2 className="text-lg font-semibold text-foreground">{tModels("title")}</h2>
        <p className="mt-1 text-sm text-muted">{tModels("serverHint")}</p>
        <Card className="mt-4 space-y-3">
          <StemModelToggles flags={models} saved={saved.models} onChange={setModels} />
        </Card>
      </section>

      <section>
        <h2 className="text-lg font-semibold text-foreground">{t("app.title")}</h2>
        <p className="mt-1 text-sm text-muted">{t("app.hint")}</p>
        <Card className="mt-4 space-y-3">
          <ToggleRow
            name="pwaEnabled"
            label={t("app.pwa.label")}
            description={t("app.pwa.description")}
            checked={app.pwaEnabled}
            onChange={(pwaEnabled) => setApp((prev) => ({ ...prev, pwaEnabled }))}
          />
          <ToggleRow
            name="pushEnabled"
            label={t("app.push.label")}
            description={t("app.push.description")}
            checked={app.pushEnabled}
            onChange={(pushEnabled) => setApp((prev) => ({ ...prev, pushEnabled }))}
          />
          {app.pushEnabled && !app.pwaEnabled && <p className="text-xs text-warning">{t("app.iosNeedsPwa")}</p>}
        </Card>
      </section>

      <section>
        <h2 className="text-lg font-semibold text-foreground">
          {t("users.title", { count: users.length })}
        </h2>
        <p className="mt-1 text-sm text-muted">{t("users.hint")}</p>
        <Card className="mt-4 divide-y divide-border p-0">
          {users.map((u) => (
            <div key={u.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
              <input type="hidden" name="userId" value={u.id} />
              <div className="min-w-0">
                <p className="font-medium text-foreground">
                  {u.name}
                  {u.isSelf && <span className="ml-2 text-xs text-muted">{t("users.you")}</span>}
                </p>
                <p className="truncate text-sm text-muted">{u.email}</p>
                <p className="mt-1 text-xs text-muted">{u.meta}</p>
              </div>
              <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
                <label className="flex cursor-pointer items-center gap-2 text-foreground">
                  <input
                    type="checkbox"
                    name={`isServerAdmin:${u.id}`}
                    checked={permissions[u.id]?.isServerAdmin ?? false}
                    onChange={(e) => toggle(u.id, "isServerAdmin", e.target.checked)}
                    className="h-4 w-4 accent-primary"
                  />
                  {t("users.serverAdmin")}
                </label>
                <label
                  className={`flex items-center gap-2 ${
                    policy === "SELECTED" ? "cursor-pointer text-foreground" : "text-muted"
                  }`}
                  title={policy === "SELECTED" ? undefined : t("users.canCreateBandsInactive")}
                >
                  <input
                    type="checkbox"
                    name={`canCreateBands:${u.id}`}
                    checked={permissions[u.id]?.canCreateBands ?? false}
                    onChange={(e) => toggle(u.id, "canCreateBands", e.target.checked)}
                    className="h-4 w-4 accent-primary"
                  />
                  {t("users.canCreateBands")}
                </label>
              </div>
            </div>
          ))}
        </Card>
        {policy !== "SELECTED" && (
          <p className="mt-2 text-xs text-muted">{t("users.canCreateBandsInactive")}</p>
        )}
      </section>

      <div className="fixed inset-x-0 bottom-0 z-10 border-t border-border bg-surface/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-end gap-3 px-4 py-3">
          {showError ? (
            <FieldError>{state?.error}</FieldError>
          ) : dirty ? (
            <p className="text-sm text-muted">{t("unsaved")}</p>
          ) : (
            state?.success && !pending && <p className="text-sm text-success">{state.success}</p>
          )}
          <Button type="submit" disabled={pending || !dirty}>
            <Save className="h-4 w-4" />
            {pending ? t("saving") : t("save")}
          </Button>
        </div>
      </div>
    </form>
  );
}
