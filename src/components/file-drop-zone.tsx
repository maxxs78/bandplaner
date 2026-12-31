"use client";

import { useEffect, useRef, useState, type ChangeEvent, type DragEvent, type ReactNode, type RefObject } from "react";
import { FileCheck, Upload } from "lucide-react";
import { useTranslations } from "next-intl";
import clsx from "clsx";

const hasFiles = (transfer: DataTransfer | null) => transfer?.types.includes("Files") ?? false;

/** Prueft wie der Auswahldialog des Browsers: Endungen (".mp3") oder Typen ("audio/*"). */
function matchesAccept(file: File, accept: string | undefined) {
  if (!accept) return true;
  const name = file.name.toLowerCase();
  return accept
    .toLowerCase()
    .split(",")
    .map((rule) => rule.trim())
    .some((rule) =>
      rule.startsWith(".")
        ? name.endsWith(rule)
        : rule.endsWith("/*")
          ? file.type.startsWith(rule.slice(0, -1))
          : file.type === rule
    );
}

/**
 * Macht ein Element zur Ablageflaeche fuer ein Dateifeld. Abgelegte Dateien landen im
 * Feld selbst und loesen dessen "change" aus - fuer Formulare also wie ausgewaehlt.
 */
export function useFileDrop(
  inputRef: RefObject<HTMLInputElement | null>,
  { accept, multiple = false, disabled = false }: { accept?: string; multiple?: boolean; disabled?: boolean }
) {
  const t = useTranslations("fileDrop");
  /** Irgendwo ueber der Seite werden Dateien gezogen. */
  const [dragging, setDragging] = useState(false);
  const [over, setOver] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const stop = () => {
      clearTimeout(timer);
      setDragging(false);
      setOver(false);
    };
    // "dragover" kommt laufend, solange gezogen wird; bleibt es aus, ist das Ziehen vorbei.
    const onDragOver = (e: globalThis.DragEvent) => {
      if (!hasFiles(e.dataTransfer)) return;
      // Neben der Flaeche: sonst wuerde der Browser die Datei oeffnen und die Seite verlassen.
      if (!e.defaultPrevented) {
        e.preventDefault();
        e.dataTransfer!.dropEffect = "none";
      }
      setDragging(true);
      clearTimeout(timer);
      timer = setTimeout(stop, 600);
    };
    const onDrop = (e: globalThis.DragEvent) => {
      if (hasFiles(e.dataTransfer)) e.preventDefault();
      stop();
    };
    window.addEventListener("dragover", onDragOver);
    window.addEventListener("drop", onDrop);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("dragover", onDragOver);
      window.removeEventListener("drop", onDrop);
    };
  }, []);

  function onDragOver(e: DragEvent) {
    if (!hasFiles(e.dataTransfer)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = disabled ? "none" : "copy";
    setOver(!disabled);
  }

  function onDragLeave(e: DragEvent) {
    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false);
  }

  function onDrop(e: DragEvent) {
    if (!hasFiles(e.dataTransfer)) return;
    e.preventDefault();
    const input = inputRef.current;
    const files = [...e.dataTransfer.files];
    if (disabled || !input || files.length === 0) return;
    if (!multiple && files.length > 1) return setError(t("onlyOne"));
    const fitting = files.filter((file) => matchesAccept(file, accept));
    const others = files.filter((file) => !fitting.includes(file));
    setError(others.length > 0 ? t("wrongType", { names: others.map((file) => file.name).join(", ") }) : null);
    if (fitting.length === 0) return;
    const transfer = new DataTransfer();
    fitting.forEach((file) => transfer.items.add(file));
    input.files = transfer.files;
    input.dispatchEvent(new Event("change", { bubbles: true }));
  }

  return {
    dragging: dragging && !disabled,
    over,
    error,
    clearError: () => setError(null),
    dropProps: { onDragOver, onDragLeave, onDrop },
  };
}

/** Rahmen einer Ablageflaeche; hebt sich hervor, sobald Dateien ueber die Seite gezogen werden. */
export function dropZoneClassName({ dragging, over }: { dragging: boolean; over: boolean }) {
  return clsx(
    "rounded-lg border-2 border-dashed transition-colors",
    over ? "border-primary bg-primary/20" : dragging ? "border-primary bg-primary/10" : "border-primary/40 bg-primary/5"
  );
}

/** Dateifeld als sichtbare Flaeche: anklicken, um auszuwaehlen, oder Dateien darauf ablegen. */
export function FileDropZone({
  hint,
  accept,
  multiple,
  disabled,
  onChange,
  ...props
}: {
  /** Zusatz unter der Aufforderung, z. B. erlaubte Groesse. */
  hint?: ReactNode;
  id?: string;
  name?: string;
  accept?: string;
  multiple?: boolean;
  required?: boolean;
  disabled?: boolean;
  "aria-label"?: string;
  onChange?: (e: ChangeEvent<HTMLInputElement>) => void;
}) {
  const t = useTranslations("fileDrop");
  const inputRef = useRef<HTMLInputElement>(null);
  const [names, setNames] = useState<string[]>([]);
  const { dragging, over, error, clearError, dropProps } = useFileDrop(inputRef, { accept, multiple, disabled });

  // Nach dem Hochladen setzen die Formulare sich zurueck.
  useEffect(() => {
    const form = inputRef.current?.form;
    const clear = () => setNames([]);
    form?.addEventListener("reset", clear);
    return () => form?.removeEventListener("reset", clear);
  }, []);

  const Icon = names.length > 0 ? FileCheck : Upload;
  const mark = (chunks: ReactNode) => <span className="font-medium text-primary">{chunks}</span>;
  return (
    <div>
      <div
        {...dropProps}
        className={clsx(
          "relative flex min-h-24 flex-col items-center justify-center gap-1 px-4 py-4 text-center text-sm text-foreground",
          "focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/20",
          dropZoneClassName({ dragging, over }),
          disabled ? "opacity-60" : !over && !dragging && "hover:border-primary"
        )}
      >
        <Icon className={clsx("h-5 w-5", names.length > 0 || dragging ? "text-primary" : "text-muted")} aria-hidden />
        {over ? (
          <span className="font-medium text-primary">{t("release")}</span>
        ) : names.length > 0 ? (
          <span className="max-w-full break-words font-medium">{names.join(", ")}</span>
        ) : (
          <>
            <span className="pointer-coarse:hidden">{t.rich(multiple ? "multiple" : "single", { mark })}</span>
            {/* Auf Handy und Tablet gibt es nichts zu ziehen. */}
            <span className="hidden font-medium text-primary pointer-coarse:inline">
              {t(multiple ? "chooseMultiple" : "choose")}
            </span>
          </>
        )}
        {hint && <span className="text-xs text-muted">{hint}</span>}
        {/* Liegt unsichtbar ueber der ganzen Flaeche: Klick, Tastatur und Pflichtfeld-Hinweis kommen vom Browser. */}
        <input
          {...props}
          ref={inputRef}
          type="file"
          accept={accept}
          multiple={multiple}
          disabled={disabled}
          title=""
          aria-label={props["aria-label"] ?? (props.id ? undefined : t(multiple ? "chooseMultiple" : "choose"))}
          onChange={(e) => {
            // Beim Ablegen hat useFileDrop die Meldung zu dieser Auswahl schon gesetzt.
            if (e.nativeEvent.isTrusted) clearError();
            onChange?.(e);
            setNames([...(e.target.files ?? [])].map((file) => file.name));
          }}
          className="absolute inset-0 h-full w-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
        />
      </div>
      {error && (
        <p role="alert" className="mt-1 text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
