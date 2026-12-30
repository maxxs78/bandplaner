"use client";

import { useActionState, useRef, useState, startTransition } from "react";
import { Save } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Select, FieldError } from "@/components/ui/input";
import {
  AREA_LEVELS,
  DEFAULT_GUEST_PERMISSIONS,
  DEFAULT_MEMBER_PERMISSIONS,
  FINANCE_VISIBILITIES,
  PERMISSION_AREAS,
  PERMISSION_FLAGS,
  RESTRICTED_MEMBER_PERMISSIONS,
  samePermissions,
  type FinanceVisibility,
  type MemberPermissions,
  type PermissionArea,
  type PermissionLevel,
} from "@/lib/band-permissions";
import type { FormState } from "@/app/(app)/bands/[bandId]/settings/actions";

type Column = "member" | "guest";
type Matrix = Record<Column, MemberPermissions>;

function sameMatrix(a: Matrix, b: Matrix) {
  return samePermissions(a.member, b.member) && samePermissions(a.guest, b.guest);
}

/**
 * Rechte-Matrix fuer Mitglieder und Gaeste (Band-Einstellungen). Bereiche
 * abgeschalteter Module werden ausgeblendet, ihr Wert aber unveraendert
 * mitgeschickt. Finanzen gibt es nur fuer Mitglieder. Absenden per onSubmit +
 * startTransition statt <form action>, damit React 19 die Auswahl nach dem
 * Speichern nicht zuruecksetzt.
 */
export function MemberPermissionsForm({
  action,
  initialPermissions,
  initialGuestPermissions,
  hiddenAreas,
  showFinance,
  showStems,
}: {
  action: (prevState: FormState, formData: FormData) => Promise<FormState>;
  initialPermissions: MemberPermissions;
  initialGuestPermissions: MemberPermissions;
  hiddenAreas: PermissionArea[];
  showFinance: boolean;
  showStems: boolean;
}) {
  const t = useTranslations("bandSettings.memberPermissions");
  const initial: Matrix = { member: initialPermissions, guest: initialGuestPermissions };
  const [matrix, setMatrix] = useState<Matrix>(initial);
  const [saved, setSaved] = useState<Matrix>(initial);
  const submitted = useRef(saved);

  const [state, formAction, pending] = useActionState(async (prev: FormState, formData: FormData) => {
    const result = await action(prev, formData);
    if (result && !result.error) setSaved(submitted.current);
    return result;
  }, undefined);

  const dirty = !sameMatrix(matrix, saved);
  const isDefault = samePermissions(matrix.member, DEFAULT_MEMBER_PERMISSIONS);
  const isRestricted = samePermissions(matrix.member, RESTRICTED_MEMBER_PERMISSIONS);
  const guestsViewOnly = samePermissions(matrix.guest, DEFAULT_GUEST_PERMISSIONS);

  function update(column: Column, patch: Partial<MemberPermissions>) {
    setMatrix((m) => ({ ...m, [column]: { ...m[column], ...patch } }));
  }

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    submitted.current = matrix;
    startTransition(() => {
      formAction(formData);
    });
  }

  const visibleAreas = PERMISSION_AREAS.filter((area) => !hiddenAreas.includes(area));
  const columns: Column[] = ["member", "guest"];
  const rowClass = "grid grid-cols-2 gap-2 p-3 lg:grid-cols-[minmax(0,1fr)_9rem_9rem] lg:items-start";

  function levelSelect(column: Column, area: PermissionArea) {
    const p = matrix[column];
    return (
      <div key={column} className="space-y-1">
        <span className="text-xs text-muted lg:hidden">{t(`columns.${column}`)}</span>
        <Select
          aria-label={`${t(`areas.${area}.label`)} – ${t(`columns.${column}`)}`}
          name={`${column}_${area}`}
          value={p[area]}
          onChange={(e) => update(column, { [area]: e.target.value as PermissionLevel })}
        >
          {AREA_LEVELS[area].map((level) => (
            <option key={level} value={level}>
              {t(`levels.${level}`)}
            </option>
          ))}
        </Select>
        {area === "equipment" && (
          <label className="flex cursor-pointer items-start gap-2 pt-1 text-xs text-foreground">
            <input
              type="checkbox"
              checked={p.equipment === "EDIT" || p.ownEquipment}
              disabled={p.equipment === "EDIT"}
              onChange={(e) => update(column, { ownEquipment: e.target.checked })}
              className="mt-0.5 h-4 w-4 rounded border-border accent-primary"
            />
            <span>{t("ownEquipment")}</span>
          </label>
        )}
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm text-muted">{t("presets")}</span>
        <Button
          type="button"
          size="sm"
          variant={isDefault ? "primary" : "secondary"}
          onClick={() => setMatrix((m) => ({ ...m, member: { ...DEFAULT_MEMBER_PERMISSIONS } }))}
        >
          {t("presetDefault")}
        </Button>
        <Button
          type="button"
          size="sm"
          variant={isRestricted ? "primary" : "secondary"}
          onClick={() => setMatrix((m) => ({ ...m, member: { ...RESTRICTED_MEMBER_PERMISSIONS } }))}
        >
          {t("presetRestricted")}
        </Button>
        <Button
          type="button"
          size="sm"
          variant={guestsViewOnly ? "primary" : "secondary"}
          onClick={() => setMatrix((m) => ({ ...m, guest: { ...DEFAULT_GUEST_PERMISSIONS } }))}
        >
          {t("presetGuestsViewOnly")}
        </Button>
      </div>

      <div className="divide-y divide-border rounded-lg border border-border">
        <div className={`${rowClass} hidden text-xs font-semibold uppercase tracking-wide text-muted lg:grid`}>
          <span>{t("columns.area")}</span>
          <span>{t("columns.member")}</span>
          <span>{t("columns.guest")}</span>
        </div>
        {visibleAreas.map((area) => (
          <div key={area} className={rowClass}>
            <div className="col-span-2 min-w-0 lg:col-span-1">
              <p className="text-sm font-medium text-foreground">{t(`areas.${area}.label`)}</p>
              <p className="text-xs text-muted">{t(`areas.${area}.hint`)}</p>
            </div>
            {columns.map((column) => levelSelect(column, area))}
          </div>
        ))}
        {showStems &&
          (["stemSeparation", "stemDownload"] as const).map((flag) => (
            <div key={flag} className={rowClass}>
              <div className="col-span-2 min-w-0 lg:col-span-1">
                <p className="text-sm font-medium text-foreground">{t(`areas.${flag}.label`)}</p>
                <p className="text-xs text-muted">{t(`areas.${flag}.hint`)}</p>
              </div>
              {columns.map((column) => (
                <label key={column} className="flex cursor-pointer items-center gap-2 text-sm text-foreground">
                  <input
                    type="checkbox"
                    checked={matrix[column][flag]}
                    aria-label={`${t(`areas.${flag}.label`)} – ${t(`columns.${column}`)}`}
                    onChange={(e) => update(column, { [flag]: e.target.checked })}
                    className="h-4 w-4 rounded border-border accent-primary"
                  />
                  <span className="lg:hidden">{t(`columns.${column}`)}</span>
                  <span className="hidden lg:inline">{t("allowed")}</span>
                </label>
              ))}
            </div>
          ))}
        {showFinance && (
          <div className={rowClass}>
            <div className="col-span-2 min-w-0 lg:col-span-1">
              <p className="text-sm font-medium text-foreground">{t("areas.finance.label")}</p>
              <p className="text-xs text-muted">{t("areas.finance.hint")}</p>
            </div>
            <div className="space-y-1">
              <span className="text-xs text-muted lg:hidden">{t("columns.member")}</span>
              <Select
                aria-label={`${t("areas.finance.label")} – ${t("columns.member")}`}
                name="member_finance"
                value={matrix.member.finance}
                onChange={(e) => update("member", { finance: e.target.value as FinanceVisibility })}
              >
                {FINANCE_VISIBILITIES.map((v) => (
                  <option key={v} value={v}>
                    {t(`financeLevels.${v}`)}
                  </option>
                ))}
              </Select>
            </div>
            <p className="self-center text-xs text-muted">{t("guestNoFinance")}</p>
          </div>
        )}
      </div>

      {/* Ausgeblendete Bereiche (Modul aus) behalten ihren Wert. */}
      {columns.flatMap((column) =>
        hiddenAreas.map((area) => (
          <input key={`${column}_${area}`} type="hidden" name={`${column}_${area}`} value={matrix[column][area]} />
        ))
      )}
      {!showFinance && <input type="hidden" name="member_finance" value={matrix.member.finance} />}
      {columns.flatMap((column) =>
        PERMISSION_FLAGS.map((flag) => (
          <input
            key={`${column}_${flag}`}
            type="hidden"
            name={`${column}_${flag}`}
            value={matrix[column][flag] ? "true" : "false"}
          />
        ))
      )}

      <ul className="list-disc space-y-1 pl-5 text-xs text-muted">
        <li>{t("levelsExplained")}</li>
        <li>{t("ownEquipmentHint")}</li>
        <li>{t("alwaysAllowed")}</li>
        <li>{t("notAffected")}</li>
      </ul>

      <FieldError>{!pending ? state?.error : undefined}</FieldError>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={pending || !dirty}>
          <Save className="h-4 w-4" />
          {pending ? t("saving") : t("save")}
        </Button>
        {dirty && !pending && <span className="text-sm text-muted">{t("unsaved")}</span>}
        {!dirty && state && !state.error && !pending && <span className="text-sm text-success">{t("saved")}</span>}
      </div>
    </form>
  );
}
