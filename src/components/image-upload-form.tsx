"use client";

import { useActionState, useRef, useState, useTransition } from "react";
import { Camera, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { Avatar } from "@/components/avatar";
import { dropZoneClassName, useFileDrop } from "@/components/file-drop-zone";
import { Button } from "@/components/ui/button";
import clsx from "clsx";

export type ImageFormState = { error?: string; success?: boolean } | undefined;

const ACCEPT = "image/png,image/jpeg,image/webp,image/gif";

export function ImageUploadForm({
  action,
  removeAction,
  currentSrc,
  name,
  size = "xl",
}: {
  action: (prevState: ImageFormState, formData: FormData) => Promise<ImageFormState>;
  removeAction?: () => Promise<void>;
  currentSrc?: string | null;
  name: string;
  size?: "sm" | "md" | "lg" | "xl";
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
      <Avatar src={displaySrc} name={name} size={size} />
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
          {removeAction && displaySrc && (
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
