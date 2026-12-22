"use client";

import { useActionState } from "react";
import { BellRing } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import type { ReminderState } from "@/app/(app)/bands/[bandId]/calendar/actions";

export function ReminderButton({
  action,
  count,
  disabled,
}: {
  action: () => Promise<ReminderState>;
  /** Personen ohne Rueckmeldung. */
  count: number;
  disabled: boolean;
}) {
  const t = useTranslations("calendar.reminders");
  const [state, formAction, pending] = useActionState<ReminderState>(action, undefined);
  return (
    <form action={formAction}>
      <Button type="submit" variant="secondary" size="sm" disabled={disabled || pending}>
        <BellRing className="h-4 w-4" />
        {pending ? t("sending") : t("button", { count })}
      </Button>
      {(state?.error || state?.success) && (
        <p
          role={state.error ? "alert" : "status"}
          className={state.error ? "mt-1 text-sm text-danger" : "mt-1 text-sm text-success"}
        >
          {state.error ?? state.success}
        </p>
      )}
    </form>
  );
}
