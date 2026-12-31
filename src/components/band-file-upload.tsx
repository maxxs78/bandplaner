"use client";

import type { FormEvent, ReactNode } from "react";
import { Upload } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Select, Label, FieldError } from "@/components/ui/input";
import { FileDropZone } from "@/components/file-drop-zone";
import { useFileUpload } from "@/components/use-file-upload";
import { getBandFileCategoryOptions, getBandFileVisibilityOptions } from "@/lib/band-file-categories";
import { bandFileExtension, MAX_BAND_FILE_BYTES } from "@/lib/media";

/**
 * Formular mit Kategorie und Sichtbarkeit. Fuer Termin-, Equipment- und Ortsseiten
 * steht die Verknuepfung mit "link" fest, im Dateibereich kommt sie aus "children".
 */
export function BandFileUpload({
  bandId,
  link,
  publicLinksEnabled = true,
  children,
}: {
  bandId: string;
  link?: { eventId: string } | { equipmentId: string } | { locationId: string };
  publicLinksEnabled?: boolean;
  children?: ReactNode;
}) {
  const t = useTranslations("bandFiles");
  const tForm = useTranslations("bandFiles.form");
  const tActions = useTranslations("bandFiles.actions");
  const { progress, error, setError, upload } = useFileUpload(tActions("uploadFailed"));
  const bandFileCategoryOptions = getBandFileCategoryOptions(t);
  const bandFileVisibilityOptions = getBandFileVisibilityOptions(t);
  const visibilityOptions = publicLinksEnabled
    ? bandFileVisibilityOptions
    : bandFileVisibilityOptions.filter((v) => v.value !== "PUBLIC");

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const { file, ...fields } = Object.fromEntries(new FormData(form)) as Record<string, string> & { file: File };
    if (!bandFileExtension(file.name)) return setError(tActions("typeNotAllowed"));
    if (file.size > MAX_BAND_FILE_BYTES) return setError(tActions("tooLarge"));
    const query = new URLSearchParams({ ...fields, ...link });
    upload(
      `/api/bands/${bandId}/files?${query}`,
      file,
      { "content-type": file.type || "application/octet-stream" },
      () => form.reset()
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      <FileDropZone name="file" required disabled={progress !== null} hint={tForm("sizeHint")} />
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <Label htmlFor="category">{tForm("category")}</Label>
          <Select id="category" name="category" defaultValue="OTHER">
            {bandFileCategoryOptions.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </Select>
        </div>
        <div>
          <Label htmlFor="visibility">{tForm("visibility")}</Label>
          <Select id="visibility" name="visibility" defaultValue="INTERNAL">
            {visibilityOptions.map((v) => (
              <option key={v.value} value={v.value}>
                {v.label}
              </option>
            ))}
          </Select>
        </div>
        {children}
      </div>
      <FieldError>{error}</FieldError>
      <Button type="submit" size="sm" disabled={progress !== null}>
        <Upload className="h-4 w-4" />
        {progress !== null ? tForm("uploadingPercent", { percent: progress }) : tForm("upload")}
      </Button>
    </form>
  );
}

/** Auswahl von Song, Termin, Equipment und Ort fuer den Dateibereich. */
export function BandFileLinkFields({
  events,
  songs,
  equipment,
  locations,
}: {
  events: { id: string; title: string }[];
  songs: { id: string; title: string }[];
  /** undefined, wenn das Equipment-Modul für diese Band deaktiviert ist - blendet das Feld aus. */
  equipment?: { id: string; name: string }[];
  /** undefined, wenn das Orte-Modul für diese Band deaktiviert ist - blendet das Feld aus. */
  locations?: { id: string; name: string }[];
}) {
  const tForm = useTranslations("bandFiles.form");
  return (
    <>
      <div>
        <Label htmlFor="songId">{tForm("linkedSong")}</Label>
        <Select id="songId" name="songId" defaultValue="">
          <option value="">{tForm("noSong")}</option>
          {songs.map((s) => (
            <option key={s.id} value={s.id}>
              {s.title}
            </option>
          ))}
        </Select>
      </div>
      <div>
        <Label htmlFor="eventId">{tForm("linkedEvent")}</Label>
        <Select id="eventId" name="eventId" defaultValue="">
          <option value="">{tForm("noEvent")}</option>
          {events.map((e) => (
            <option key={e.id} value={e.id}>
              {e.title}
            </option>
          ))}
        </Select>
      </div>
      {equipment && (
        <div>
          <Label htmlFor="equipmentId">{tForm("linkedEquipment")}</Label>
          <Select id="equipmentId" name="equipmentId" defaultValue="">
            <option value="">{tForm("noEquipment")}</option>
            {equipment.map((e) => (
              <option key={e.id} value={e.id}>
                {e.name}
              </option>
            ))}
          </Select>
        </div>
      )}
      {locations && (
        <div>
          <Label htmlFor="locationId">{tForm("linkedLocation")}</Label>
          <Select id="locationId" name="locationId" defaultValue="">
            <option value="">{tForm("noLocation")}</option>
            {locations.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </Select>
        </div>
      )}
    </>
  );
}
