"use client";

import { useActionState, useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Upload } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Select, FieldError } from "@/components/ui/input";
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
  const router = useRouter();
  /** Fortschritt eines Videos in Prozent; null = kein Video in Arbeit. */
  const [progress, setProgress] = useState<number | null>(null);
  const [videoError, setVideoError] = useState<string | null>(null);
  const requestRef = useRef<XMLHttpRequest | null>(null);
  const busy = pending || progress !== null;

  useEffect(() => () => requestRef.current?.abort(), []);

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
    // fetch meldet beim Hochladen keinen Fortschritt.
    const request = new XMLHttpRequest();
    requestRef.current = request;
    request.open("POST", `/api/songs/${songId}/video`);
    request.setRequestHeader("content-type", "application/octet-stream");
    request.setRequestHeader("x-filename", encodeURIComponent(file.name));
    request.setRequestHeader("x-visibility", String(data.get("visibility")));
    request.upload.onprogress = ({ loaded, total }) => setProgress(Math.floor((loaded / total) * 100));
    request.onload = () => {
      setProgress(null);
      if (request.status === 200) {
        form.reset();
        router.refresh();
        return;
      }
      let message: unknown;
      try {
        message = JSON.parse(request.responseText).error;
      } catch {
        // Keine Antwort der App, z. B. eine Fehlerseite des Proxys.
      }
      setVideoError(typeof message === "string" ? message : t("videoFailed"));
    };
    request.onerror = () => {
      setProgress(null);
      setVideoError(t("videoFailed"));
    };
    setProgress(0);
    request.send(file);
  }

  return (
    <form action={formAction} onSubmit={handleSubmit} className="flex flex-wrap items-end gap-3">
      <div className="flex-1 min-w-[200px]">
        <input
          type="file"
          name="file"
          required
          accept={ACCEPT}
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
      <Button type="submit" size="sm" disabled={busy}>
        <Upload className="h-4 w-4" />
        {progress !== null ? t("uploadingPercent", { percent: progress }) : pending ? t("uploading") : t("upload")}
      </Button>
      <p className="w-full text-xs text-muted">{t("sizeHint")}</p>
      <div className="w-full">
        <FieldError>{videoError ?? state?.error}</FieldError>
      </div>
    </form>
  );
}
