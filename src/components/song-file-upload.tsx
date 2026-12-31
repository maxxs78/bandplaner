"use client";

import { useActionState, type FormEvent } from "react";
import { Upload } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Select, FieldError } from "@/components/ui/input";
import { FileDropZone } from "@/components/file-drop-zone";
import { useFileUpload } from "@/components/use-file-upload";
import { getSongFileVisibilityOptions } from "@/lib/band-file-categories";
import { isPlayableVideo, MAX_SONG_VIDEO_BYTES, SONG_VIDEO_EXTENSIONS } from "@/lib/media";
import { SCORE_EXTENSIONS } from "@/lib/score/files";
import type { FormState } from "@/app/(app)/bands/[bandId]/songs/actions";

const ACCEPT = [
  ...["mp3", "wav", "ogg", "m4a", "pdf", ...SONG_VIDEO_EXTENSIONS, ...SCORE_EXTENSIONS].map((e) => `.${e}`),
  "audio/*",
  "application/pdf",
].join(",");

export function SongFileUpload({
  action,
  songId,
  privateOnly = false,
}: {
  action: (prevState: FormState, formData: FormData) => Promise<FormState>;
  songId: string;
  /** Ohne "Songs bearbeiten" (Rechte-Matrix) nur private Dateien hochladen. */
  privateOnly?: boolean;
}) {
  const [state, formAction, pending] = useActionState(action, undefined);
  const t = useTranslations("songs.fileUpload");
  const { progress, error: videoError, setError: setVideoError, upload } = useFileUpload(t("videoFailed"));
  const busy = pending || progress !== null;

  /** Videos gehen an eine eigene Adresse: Sie sind groesser, als Formulare sein duerfen. */
  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    const form = e.currentTarget;
    const data = new FormData(form);
    const file = data.get("file") as File;
    setVideoError(null);
    if (!isPlayableVideo(file.name)) return;
    e.preventDefault();
    if (file.size > MAX_SONG_VIDEO_BYTES) {
      setVideoError(t("videoTooLarge"));
      return;
    }
    upload(
      `/api/songs/${songId}/video`,
      file,
      { "content-type": "application/octet-stream", "x-visibility": String(data.get("visibility")) },
      () => form.reset()
    );
  }

  return (
    <form action={formAction} onSubmit={handleSubmit} className="flex flex-wrap items-end gap-3">
      <div className="w-full">
        <FileDropZone name="file" required accept={ACCEPT} disabled={busy} hint={t("sizeHint")} />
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
      <Button type="submit" size="sm" disabled={busy}>
        <Upload className="h-4 w-4" />
        {progress !== null ? t("uploadingPercent", { percent: progress }) : pending ? t("uploading") : t("upload")}
      </Button>
      <div className="w-full">
        <FieldError>{videoError ?? state?.error}</FieldError>
      </div>
    </form>
  );
}
