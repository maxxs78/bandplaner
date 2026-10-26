"use client";

import { useActionState, useRef, useState } from "react";
import { Plus, Save, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Input, Label, Select, Textarea, FieldError } from "@/components/ui/input";
import { MAX_POLL_OPTIONS } from "@/lib/date-polls";
import type { FormState } from "@/app/(app)/bands/[bandId]/calendar/polls/actions";

const typeValues = ["REHEARSAL", "GIG", "MEETING", "OTHER"] as const;
const DEFAULT_DURATION_MIN = 120;

type OptionRow = { key: number; start: string; end: string };

function pad(n: number) {
  return String(n).padStart(2, "0");
}

/** "YYYY-MM-DDTHH:mm" (datetime-local) + Minuten -> wieder datetime-local, in Ortszeit. */
function addMinutes(local: string, minutes: number) {
  const d = new Date(local);
  if (Number.isNaN(d.getTime())) return "";
  d.setMinutes(d.getMinutes() + minutes);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function minutesBetween(startLocal: string, endLocal: string) {
  const diff = (new Date(endLocal).getTime() - new Date(startLocal).getTime()) / 60000;
  return Number.isFinite(diff) && diff > 0 ? diff : null;
}

export function DatePollForm({
  action,
  locations,
}: {
  action: (prevState: FormState, formData: FormData) => Promise<FormState>;
  /** Nur uebergeben, wenn das Orte-Modul der Band aktiv ist - sonst bleibt es beim Freitextfeld. */
  locations?: { id: string; name: string; address: string | null }[];
}) {
  const [state, formAction, pending] = useActionState(action, undefined);
  const t = useTranslations("datePolls.form");
  const tEventTypes = useTranslations("calendar.eventTypes");
  const nextKey = useRef(3);
  const [rows, setRows] = useState<OptionRow[]>([
    { key: 1, start: "", end: "" },
    { key: 2, start: "", end: "" },
  ]);
  // Zuletzt gewaehlte Dauer: neue Vorschlaege uebernehmen sie, sobald ein Beginn eingetragen wird.
  const [duration, setDuration] = useState(DEFAULT_DURATION_MIN);
  const [locationId, setLocationId] = useState("");

  function updateRow(key: number, patch: Partial<OptionRow>) {
    setRows((current) => current.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  }

  function handleStartChange(row: OptionRow, start: string) {
    const keepEnd = row.end && minutesBetween(start, row.end) !== null;
    updateRow(row.key, { start, end: keepEnd ? row.end : start ? addMinutes(start, duration) : "" });
  }

  function handleEndChange(row: OptionRow, end: string) {
    updateRow(row.key, { end });
    const minutes = row.start && end ? minutesBetween(row.start, end) : null;
    if (minutes !== null) setDuration(minutes);
  }

  function addRow() {
    setRows((current) => {
      if (current.length >= MAX_POLL_OPTIONS) return current;
      const last = current[current.length - 1];
      // Praktisch fuer "gleiche Zeit, anderer Tag": Vorschlag beginnt am Folgetag der letzten Option.
      const start = last?.start ? addMinutes(last.start, 24 * 60) : "";
      const end = start ? addMinutes(start, duration) : "";
      return [...current, { key: nextKey.current++, start, end }];
    });
  }

  function removeRow(key: number) {
    setRows((current) => (current.length > 2 ? current.filter((r) => r.key !== key) : current));
  }

  return (
    <form action={formAction} className="space-y-4">
      <div>
        <Label htmlFor="title">{t("title")}</Label>
        <Input id="title" name="title" required minLength={2} />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <Label htmlFor="type">{t("type")}</Label>
          <Select id="type" name="type" defaultValue="REHEARSAL">
            {typeValues.map((value) => (
              <option key={value} value={value}>
                {tEventTypes(value)}
              </option>
            ))}
          </Select>
        </div>
        <div>
          <Label htmlFor={locations ? "locationId" : "location"}>{t("location")}</Label>
          {locations ? (
            <>
              <Select
                id="locationId"
                name="locationId"
                value={locationId}
                onChange={(e) => setLocationId(e.target.value)}
              >
                <option value="">{t("locationText")}</option>
                {locations.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                  </option>
                ))}
              </Select>
              {locationId === "" && (
                <Input id="location" name="location" placeholder={t("locationPlaceholder")} className="mt-2" />
              )}
            </>
          ) : (
            <Input id="location" name="location" placeholder={t("locationPlaceholder")} />
          )}
        </div>
      </div>

      <div>
        <Label htmlFor="description">{t("description")}</Label>
        <Textarea id="description" name="description" rows={3} />
      </div>

      <fieldset className="space-y-3">
        <legend className="text-sm font-medium text-foreground">{t("optionsHeading")}</legend>
        <p className="text-xs text-muted">{t("optionsHint")}</p>
        {rows.map((row, index) => (
          <div key={row.key} className="rounded-lg border border-border p-3">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-sm font-medium text-foreground">{t("optionLabel", { number: index + 1 })}</span>
              {rows.length > 2 && (
                <button
                  type="button"
                  onClick={() => removeRow(row.key)}
                  aria-label={t("removeOption")}
                  title={t("removeOption")}
                  className="rounded-md p-1 text-muted hover:bg-surface-muted hover:text-foreground"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label htmlFor={`optionStart-${row.key}`}>{t("start")}</Label>
                <Input
                  id={`optionStart-${row.key}`}
                  name="optionStart"
                  type="datetime-local"
                  value={row.start}
                  onChange={(e) => handleStartChange(row, e.target.value)}
                />
              </div>
              <div>
                <Label htmlFor={`optionEnd-${row.key}`}>{t("end")}</Label>
                <Input
                  id={`optionEnd-${row.key}`}
                  name="optionEnd"
                  type="datetime-local"
                  value={row.end}
                  onChange={(e) => handleEndChange(row, e.target.value)}
                />
              </div>
            </div>
          </div>
        ))}
        {rows.length < MAX_POLL_OPTIONS && (
          <Button type="button" variant="secondary" size="sm" onClick={addRow}>
            <Plus className="h-4 w-4" />
            {t("addOption")}
          </Button>
        )}
      </fieldset>

      <p className="text-xs text-muted">{t("audience")}</p>
      <FieldError>{state?.error}</FieldError>
      <Button type="submit" disabled={pending}>
        <Save className="h-4 w-4" />
        {pending ? t("saving") : t("submit")}
      </Button>
    </form>
  );
}
