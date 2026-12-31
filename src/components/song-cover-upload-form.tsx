"use client";

import { useActionState, useRef, useState, useTransition } from "react";
import { Camera, Music, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { dropZoneClassName, useFileDrop } from "@/components/file-drop-zone";
import { Button } from "@/components/ui/button";
import clsx from "clsx";
import type { ImageFormState } from "@/components/image-upload-form";

const ACCEPT = "image/png,image/jpeg,image/webp,image/gif";

/**
 * Wie ImageUploadForm (Avatare/Band-Bild), aber mit quadratischem statt
 * rundem Vorschaubild - passend zum Cover-Stil in Songliste/-detailansicht.
 */
export function SongCoverUploadForm({
  action,
  removeAction,
  currentSrc,
}: {
  action: (prevState: ImageFormState, formData: FormData) => Promise<ImageFormState>;
  removeAction: () => Promise<void>;
  currentSrc?: string | null;
}) {
  const [state, formAction, pending] = useActionState(action, undefined);
  const [preview, setPreview] = useState<string | null>(null);
  const [removing, startRemoveTransition] = useTransition();
  const inputRef = useRef<HTMLInputElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const t = useTranslations("imageUpload");
  const tDrop = useTranslations("fileDrop");
  const { dropProps, dragging, over, error: dropError } = useFileDrop(inputRef, {
    accept: ACCEPT,
    disabled: pending || removing,
  });

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setPreview(reader.result as string);
    reader.readAsDataURL(file);
    formRef.current?.requestSubmit();
  }

  const displaySrc = preview ?? currentSrc;

  return (
    <form
      ref={formRef}
      action={formAction}
      {...dropProps}
      className={clsx("flex items-center gap-4 p-3", dropZoneClassName({ dragging, over }))}
    >
      {displaySrc ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={displaySrc}
          alt=""
          className="h-16 w-16 shrink-0 rounded-md border border-border object-cover"
        />
      ) : (
        <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-md border border-border bg-surface-muted text-muted">
          <Music className="h-6 w-6" />
        </span>
      )}
      <div>
        <input
          ref={inputRef}
          type="file"
          name="image"
          accept={ACCEPT}
          className="hidden"
          onChange={handleFileChange}
        />
        <div className="flex gap-2">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={pending || removing}
            onClick={() => inputRef.current?.click()}
          >
            <Camera className="h-4 w-4" />
            {pending ? t("uploading") : t("change")}
          </Button>
          {displaySrc && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={pending || removing}
              onClick={() => {
                setPreview(null);
                startRemoveTransition(() => removeAction());
              }}
            >
              <X className="h-4 w-4" />
              {t("remove")}
            </Button>
          )}
        </div>
        <p className={clsx("mt-1 text-xs pointer-coarse:hidden", over ? "font-medium text-primary" : "text-muted")}>
          {over ? tDrop("release") : tDrop("image")}
        </p>
        {(dropError ?? state?.error) && <p className="mt-1 text-sm text-danger">{dropError ?? state?.error}</p>}
      </div>
    </form>
  );
}
