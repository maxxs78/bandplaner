"use client";

import { useState } from "react";
import { Layers } from "lucide-react";
import { useTranslations } from "next-intl";
import { StemUploadForm } from "@/components/stems/stem-upload-form";
import { Button } from "@/components/ui/button";

/** Spuren zu einem Song hochladen, auch wenn es noch keine Audiodatei gibt. */
export function SongStemUpload(props: {
  bandId: string;
  songId: string;
  existing: { count: number; filename: string } | null;
}) {
  const t = useTranslations("stems.upload");
  const [open, setOpen] = useState(false);
  if (open) return <StemUploadForm {...props} fileId={null} onClose={() => setOpen(false)} />;
  return (
    <Button type="button" variant="secondary" size="sm" onClick={() => setOpen(true)}>
      <Layers className="h-4 w-4" />
      {t("title")}
    </Button>
  );
}
