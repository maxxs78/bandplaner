"use client";

import { useActionState, useEffect } from "react";
import { Plus, Save } from "lucide-react";
import { useTranslations } from "next-intl";
import {
  createAbsenceAction,
  updateAbsenceAction,
  type FormState,
} from "@/app/(app)/bands/[bandId]/availability/actions";
import { Button } from "@/components/ui/button";
import { Input, Label, FieldError } from "@/components/ui/input";

export type AbsenceDefaults = { id: string; startDate: string; endDate: string; reason: string };

/** Neue Abwesenheit anlegen oder - mit `absence` - eine eigene bearbeiten. */
export function AbsenceForm({
  bandId,
  absence,
  onDone,
}: {
  bandId: string;
  absence?: AbsenceDefaults;
  onDone?: () => void;
}) {
  const boundAction = absence
    ? updateAbsenceAction.bind(null, bandId, absence.id)
    : createAbsenceAction.bind(null, bandId);
  const [state, formAction, pending] = useActionState<FormState, FormData>(
    boundAction,
    undefined
  );
  const t = useTranslations("absenceForm");
  const idPrefix = absence ? `absence-${absence.id}-` : "";

  useEffect(() => {
    if (absence && state && !state.error) onDone?.();
  }, [absence, state, onDone]);

  return (
    <form action={formAction} className="flex flex-wrap items-end gap-3">
      <div>
        <Label htmlFor={`${idPrefix}startDate`}>{t("from")}</Label>
        <Input
          id={`${idPrefix}startDate`}
          name="startDate"
          type="date"
          required
          defaultValue={absence?.startDate}
        />
      </div>
      <div>
        <Label htmlFor={`${idPrefix}endDate`}>{t("to")}</Label>
        <Input id={`${idPrefix}endDate`} name="endDate" type="date" required defaultValue={absence?.endDate} />
      </div>
      <div className="flex-1 min-w-[160px]">
        <Label htmlFor={`${idPrefix}reason`}>{t("reason")}</Label>
        <Input
          id={`${idPrefix}reason`}
          name="reason"
          type="text"
          placeholder={t("reasonPlaceholder")}
          defaultValue={absence?.reason}
        />
      </div>
      <Button type="submit" disabled={pending}>
        {absence ? <Save className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
        {pending ? t("saving") : absence ? t("save") : t("submit")}
      </Button>
      {absence && onDone && (
        <Button type="button" variant="ghost" onClick={onDone}>
          {t("cancel")}
        </Button>
      )}
      <div className="w-full">
        <FieldError>{state?.error}</FieldError>
      </div>
    </form>
  );
}
