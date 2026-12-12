"use client";

import { useCallback, useState, type ReactNode } from "react";
import { Pencil } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { AbsenceForm, type AbsenceDefaults } from "@/components/absence-form";

/**
 * Eine Abwesenheit in der Liste. Die eigene laesst sich inline bearbeiten;
 * `deleteButton` (vom Server gerendert) erscheint nur, wenn Entfernen erlaubt ist.
 */
export function AbsenceRow({
  bandId,
  name,
  summary,
  absence,
  canEdit,
  deleteButton,
}: {
  bandId: string;
  name: string;
  summary: string;
  absence: AbsenceDefaults;
  canEdit: boolean;
  deleteButton?: ReactNode;
}) {
  const [editing, setEditing] = useState(false);
  const t = useTranslations("absenceForm");
  const close = useCallback(() => setEditing(false), []);

  if (editing) {
    return (
      <Card>
        <p className="mb-2 font-medium text-foreground">{name}</p>
        <AbsenceForm bandId={bandId} absence={absence} onDone={close} />
      </Card>
    );
  }

  return (
    <Card className="flex items-center justify-between gap-3">
      <div>
        <p className="font-medium text-foreground">{name}</p>
        <p className="text-sm text-muted">{summary}</p>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        {canEdit && (
          <Button type="button" variant="ghost" size="sm" onClick={() => setEditing(true)}>
            <Pencil className="h-4 w-4" />
            {t("edit")}
          </Button>
        )}
        {deleteButton}
      </div>
    </Card>
  );
}
