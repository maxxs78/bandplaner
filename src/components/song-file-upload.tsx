"use client";

import { useActionState } from "react";
import { Upload } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Select, FieldError } from "@/components/ui/input";
import { getSongFileVisibilityOptions } from "@/lib/band-file-categories";
import { SCORE_EXTENSIONS } from "@/lib/score/files";
import type { FormState } from "@/app/(app)/bands/[bandId]/songs/actions";

export function SongFileUpload({
  action,
  privateOnly = false,
}: {
  action: (prevState: FormState, formData: FormData) => Promise<FormState>;
  /** Ohne "Songs bearbeiten" (Rechte-Matrix) nur private Dateien hochladen. */
  privateOnly?: boolean;
}) {
  const [state, formAction, pending] = useActionState(action, undefined);
  const t = useTranslations("songs.fileUpload");

  return (
    <form action={formAction} className="flex flex-wrap items-end gap-3">
      <div className="flex-1 min-w-[200px]">
        <input
          type="file"
          name="file"
          required
          accept={`.mp3,.wav,.ogg,.m4a,.pdf,${SCORE_EXTENSIONS.map((e) => `.${e}`).join(",")},audio/*,application/pdf`}
          className="block w-full text-sm text-foreground file:mr-3 file:rounded-lg file:border-0 file:bg-surface-muted file:px-3 file:py-2 file:text-sm file:font-medium file:text-foreground hover:file:bg-border"
        />
      </div>
      <Select name="visibility" defaultValue={privateOnly ? "PRIVATE" : "BAND"} className="max-w-[14rem]">
        {getSongFileVisibilityOptions(t)
          .filter((v) => !privateOnly || v.value === "PRIVATE")
          .map((v) => (
            <option key={v.value} value={v.value}>
              {v.label}
            </option>
          ))}
      </Select>
      <Button type="submit" size="sm" disabled={pending}>
        <Upload className="h-4 w-4" />
        {pending ? t("uploading") : t("upload")}
      </Button>
      <div className="w-full">
        <FieldError>{state?.error}</FieldError>
      </div>
    </form>
  );
}
