"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { Layers, ListMusic, Metronome, MoreHorizontal, Pencil, Trash2, Unlink, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Input, Label, Select } from "@/components/ui/input";
import { StemUploadForm, type StemUploadProps } from "@/components/stems/stem-upload-form";

export type FileEditData = { filename: string; category?: string; visibility: string };

type ConfirmedAction = { label: string; confirmMessage: string; action: () => Promise<void> };

/**
 * Menue "..." am Ende einer Dateizeile. Bearbeiten, Verknuepfung loesen und
 * Loeschen liegen bewusst nicht offen in der Zeile: Loeschen war dort zu leicht
 * versehentlich zu treffen. Es steht im Menue ganz unten, abgesetzt, und fragt
 * weiterhin nach. "Bearbeiten" klappt das Formular in der Zeile auf.
 */
export function FileActionsMenu({
  filename,
  edit,
  unlink,
  stems,
  sync,
  stage,
  remove,
}: {
  filename: string;
  edit?: Omit<React.ComponentProps<typeof FileEditForm>, "filename" | "onClose">;
  unlink?: ConfirmedAction;
  /** Getrennte Spuren zu einer Audiodatei; nur mit dem passenden Recht. */
  stems?: { upload: StemUploadProps; remove?: ConfirmedAction };
  /** Aufnahme mit einer Notendatei synchronisieren, ein Eintrag je Notendatei. */
  sync?: { label: string; href: string }[];
  /** Notendatei fuer Metronom und Buehne festlegen. */
  stage?: Omit<ConfirmedAction, "confirmMessage">;
  remove?: Omit<ConfirmedAction, "label">;
}) {
  const t = useTranslations("fileEdit");
  const tCommon = useTranslations("common");
  const tStems = useTranslations("stems");
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [uploadingStems, setUploadingStems] = useState(false);
  const [pending, startTransition] = useTransition();
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    function handlePointerDown(e: PointerEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) setOpen(false);
    }
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key !== "Escape") return;
      setOpen(false);
      triggerRef.current?.focus();
    }
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  if (editing && edit) {
    return <FileEditForm {...edit} filename={filename} onClose={() => setEditing(false)} />;
  }

  if (uploadingStems && stems) {
    return <StemUploadForm {...stems.upload} onClose={() => setUploadingStems(false)} />;
  }

  function run({ confirmMessage, action }: Omit<ConfirmedAction, "label">) {
    setOpen(false);
    if (confirm(confirmMessage)) startTransition(() => action());
  }

  const itemClass = "flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-surface-muted";

  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        ref={triggerRef}
        type="button"
        aria-expanded={open}
        aria-label={t("actionsFor", { filename })}
        title={t("actions")}
        disabled={pending}
        onClick={() => setOpen((o) => !o)}
        className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg text-muted hover:bg-surface-muted hover:text-foreground disabled:opacity-50"
      >
        <MoreHorizontal className="h-5 w-5" aria-hidden />
      </button>
      {open && (
        <div className="absolute right-0 z-20 mt-1 w-56 overflow-hidden rounded-md border border-border bg-surface py-1 shadow-lg">
          {edit && (
            <button
              type="button"
              className={`${itemClass} text-foreground`}
              onClick={() => {
                setOpen(false);
                setEditing(true);
              }}
            >
              <Pencil className="h-4 w-4 text-muted" aria-hidden />
              {t("edit")}
            </button>
          )}
          {unlink && (
            <button type="button" className={`${itemClass} text-foreground`} onClick={() => run(unlink)}>
              <Unlink className="h-4 w-4 text-muted" aria-hidden />
              {unlink.label}
            </button>
          )}
          {stems && (
            <button
              type="button"
              className={`${itemClass} text-foreground`}
              onClick={() => {
                setOpen(false);
                setUploadingStems(true);
              }}
            >
              <Layers className="h-4 w-4 text-muted" aria-hidden />
              {tStems("upload.title")}
            </button>
          )}
          {sync?.map((entry) => (
            <Link key={entry.href} href={entry.href} className={`${itemClass} text-foreground`}>
              <ListMusic className="h-4 w-4 shrink-0 text-muted" aria-hidden />
              <span className="min-w-0 break-words">{entry.label}</span>
            </Link>
          ))}
          {stage && (
            <button
              type="button"
              className={`${itemClass} text-foreground`}
              onClick={() => {
                setOpen(false);
                startTransition(() => stage.action());
              }}
            >
              <Metronome className="h-4 w-4 shrink-0 text-muted" aria-hidden />
              {stage.label}
            </button>
          )}
          {(edit || unlink || stems || sync?.length || stage) && (remove || stems?.remove) && <div className="my-1 border-t border-border" />}
          {stems?.remove && (
            <button type="button" className={`${itemClass} text-danger`} onClick={() => run(stems.remove!)}>
              <Layers className="h-4 w-4" aria-hidden />
              {stems.remove.label}
            </button>
          )}
          {remove && (
            <button type="button" className={`${itemClass} text-danger`} onClick={() => run(remove)}>
              <Trash2 className="h-4 w-4" aria-hidden />
              {tCommon("delete")}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function FileEditForm({
  filename,
  category,
  categoryOptions,
  visibility,
  visibilityOptions,
  visibilityHint,
  action,
  onClose,
}: {
  filename: string;
  category?: string;
  categoryOptions?: { value: string; label: string }[];
  visibility: string;
  visibilityOptions: { value: string; label: string }[];
  /** Erklaert, warum eine Auswahl fehlt. */
  visibilityHint?: string;
  action: (data: FileEditData) => Promise<void>;
  onClose: () => void;
}) {
  const [pending, startTransition] = useTransition();
  const filenameRef = useRef<HTMLInputElement>(null);
  const categoryRef = useRef<HTMLSelectElement>(null);
  const visibilityRef = useRef<HTMLSelectElement>(null);
  const t = useTranslations("fileEdit");

  return (
    <form
      className="mt-2 w-full basis-full rounded-lg border border-border bg-surface-muted p-3"
      onSubmit={(e) => {
        e.preventDefault();
        const newFilename = filenameRef.current?.value.trim();
        if (!newFilename) return;
        startTransition(async () => {
          await action({
            filename: newFilename,
            category: categoryRef.current?.value,
            visibility: visibilityRef.current?.value ?? visibility,
          });
          onClose();
        });
      }}
    >
      <div className="grid gap-3 sm:grid-cols-3">
        <div className={categoryOptions ? "" : "sm:col-span-2"}>
          <Label htmlFor="edit-filename">{t("filename")}</Label>
          <Input id="edit-filename" ref={filenameRef} defaultValue={filename} disabled={pending} />
        </div>
        {categoryOptions && (
          <div>
            <Label htmlFor="edit-category">{t("category")}</Label>
            <Select id="edit-category" ref={categoryRef} defaultValue={category} disabled={pending}>
              {categoryOptions.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </Select>
          </div>
        )}
        <div>
          <Label htmlFor="edit-visibility">{t("visibility")}</Label>
          <Select id="edit-visibility" ref={visibilityRef} defaultValue={visibility} disabled={pending}>
            {visibilityOptions.map((v) => (
              <option key={v.value} value={v.value}>
                {v.label}
              </option>
            ))}
          </Select>
        </div>
      </div>
      {visibilityHint && <p className="mt-2 text-xs text-muted">{visibilityHint}</p>}
      <div className="mt-3 flex gap-2">
        <Button type="submit" size="sm" disabled={pending}>
          {pending ? t("saving") : t("save")}
        </Button>
        <Button type="button" variant="secondary" size="sm" onClick={onClose} disabled={pending}>
          <X className="h-4 w-4" />
          {t("cancel")}
        </Button>
      </div>
    </form>
  );
}
