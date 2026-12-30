"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Trash2, Upload, X } from "lucide-react";
import { useTranslations } from "next-intl";
import {
  beginStemUploadAction,
  cancelStemUploadAction,
  discardStemMixAction,
  finishStemUploadAction,
} from "@/app/(app)/bands/[bandId]/songs/stem-actions";
import { Button } from "@/components/ui/button";
import { FieldError, Input, Select } from "@/components/ui/input";
import { createMp3Encoder } from "@/lib/mp3-encoder";
import { headroomGain, STEM_BITRATES } from "@/lib/stem-audio";
import { guessStemRole, MAX_STEM_NAME_LENGTH, MAX_STEMS, STEM_ROLES, type StemRole } from "@/lib/stem-roles";

const SAMPLE_RATE = 44100;
/** Groessere Abweichungen von der Audiodatei sprechen fuer Spuren eines anderen Songs. */
const DURATION_TOLERANCE_SEC = 2;

type Row = { key: number; file: File; role: StemRole; name: string; durationSec: number };
type Progress = { step: "checking" | "mixing" | "converting" | "uploading"; current: number; total: number };

/** Fehler mit bereits uebersetztem Text. */
class UploadError extends Error {}

async function decode(file: File) {
  return new OfflineAudioContext(2, 1, SAMPLE_RATE).decodeAudioData(await file.arrayBuffer());
}

/** Fehlertext des Servers, sonst null. */
async function uploadProblem(response: Response) {
  const data = (await response.json().catch(() => null)) as { error?: string } | null;
  return data?.error ?? null;
}

function mediaDuration(url: string) {
  return new Promise<number | null>((resolve) => {
    const audio = new Audio();
    audio.preload = "metadata";
    audio.onloadedmetadata = () => resolve(Number.isFinite(audio.duration) ? audio.duration : null);
    audio.onerror = () => resolve(null);
    audio.src = url;
  });
}

function formatDuration(sec: number) {
  const rounded = Math.round(sec);
  return `${Math.floor(rounded / 60)}:${String(rounded % 60).padStart(2, "0")}`;
}

export type StemUploadProps = {
  bandId: string;
  songId: string;
  /** Audiodatei, zu der die Spuren gehoeren. null = keine vorhanden: Aus den Spuren entsteht ein Mix. */
  fileId: string | null;
  /** Vorhandene Spuren des Songs, die ersetzt werden. */
  existing: { count: number; filename: string } | null;
};

/** Nimmt anderswo getrennte Spuren auf: im Browser in MP3 umwandeln, einzeln hochladen, dann freischalten. */
export function StemUploadForm({
  bandId,
  songId,
  fileId,
  existing,
  onClose,
}: StemUploadProps & { onClose: () => void }) {
  const t = useTranslations("stems");
  const router = useRouter();
  const [rows, setRows] = useState<Row[]>([]);
  const [songSec, setSongSec] = useState<number | null>(null);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [error, setError] = useState<string | null>(null);
  const nextKey = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  const busy = progress !== null;

  useEffect(() => {
    let current = true;
    if (fileId) void mediaDuration(`/api/song-files/${fileId}`).then((sec) => current && setSongSec(sec));
    return () => {
      current = false;
      abortRef.current?.abort();
    };
  }, [fileId]);

  useEffect(() => {
    if (!busy) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [busy]);

  async function addFiles(files: File[]) {
    setError(null);
    if (rows.length + files.length > MAX_STEMS) {
      setError(t("upload.tooMany", { max: MAX_STEMS }));
      return;
    }
    const unreadable: string[] = [];
    for (const [i, file] of files.entries()) {
      setProgress({ step: "checking", current: i + 1, total: files.length });
      try {
        const { duration } = await decode(file);
        const row: Row = {
          key: nextKey.current++,
          file,
          role: guessStemRole(file.name),
          name: "",
          durationSec: duration,
        };
        setRows((current) => [...current, row]);
      } catch {
        unreadable.push(file.name);
      }
    }
    setProgress(null);
    if (unreadable.length > 0) setError(t("upload.unreadable", { names: unreadable.join(", ") }));
  }

  const update = (key: number, change: Partial<Row>) =>
    setRows((current) => current.map((r) => (r.key === key ? { ...r, ...change } : r)));

  /** Mischt alle Spuren in voller Lautstaerke und speichert das Ergebnis als Datei des Songs. */
  async function uploadMix(mp3: ReturnType<typeof createMp3Encoder>, length: number, signal: AbortSignal) {
    const channels = [new Float32Array(length), new Float32Array(length)];
    for (const [i, row] of rows.entries()) {
      setProgress({ step: "mixing", current: i + 1, total: rows.length });
      const buffer = await decode(row.file);
      signal.throwIfAborted();
      channels.forEach((out, side) => {
        const data = buffer.getChannelData(Math.min(side, buffer.numberOfChannels - 1));
        const end = Math.min(length, data.length);
        for (let s = 0; s < end; s++) out[s] += data[s];
      });
    }
    const mix = { channels, sampleRate: SAMPLE_RATE };
    const body = await mp3.encode(mix, STEM_BITRATES.stereo, { gain: headroomGain(mix) });
    signal.throwIfAborted();
    const response = await fetch(`/api/songs/${songId}/stem-mix`, { method: "POST", body, signal });
    if (!response.ok) throw new UploadError((await uploadProblem(response)) ?? t("errors.uploadFailed"));
    return ((await response.json()) as { fileId: string }).fileId;
  }

  async function submit() {
    if (rows.length === 0) return;
    if (existing && !confirm(t("upload.replaceConfirm", existing))) return;
    setError(null);

    const abort = new AbortController();
    abortRef.current = abort;
    // Alle Spuren gleich lang, sonst liefen sie in einer Schleife auseinander.
    const durationSec = Math.max(...rows.map((r) => r.durationSec));
    const length = Math.ceil(durationSec * SAMPLE_RATE);
    const totalBytes = Math.ceil(rows.length * durationSec * ((STEM_BITRATES.stereo + STEM_BITRATES.mono) * 125));
    let setId: string | null = null;
    let mixId: string | null = null;
    let encoder: ReturnType<typeof createMp3Encoder> | null = null;
    setProgress({ step: fileId ? "converting" : "mixing", current: 1, total: rows.length });
    try {
      const mp3 = createMp3Encoder();
      encoder = mp3;
      abort.signal.addEventListener("abort", () => mp3.close());
      if (!fileId) mixId = await uploadMix(mp3, length, abort.signal);

      const begun = await beginStemUploadAction(bandId, fileId ?? mixId!, {
        durationSec,
        totalBytes,
        stems: rows.map(({ role, name }) => ({ role, name })),
        publishesFile: mixId !== null,
      });
      if ("error" in begun) throw new UploadError(begun.error);
      setId = begun.setId;
      abort.signal.throwIfAborted();

      for (const [i, row] of rows.entries()) {
        const at = { current: i + 1, total: rows.length };
        setProgress({ step: "converting", ...at });
        const buffer = await decode(row.file);
        const left = buffer.getChannelData(0);
        const right = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : left;
        const mono = right === left ? left : left.map((value, s) => (value + right[s]) / 2);
        const files = {
          stereo: await mp3.encode({ channels: [left, right], sampleRate: SAMPLE_RATE }, STEM_BITRATES.stereo, { length }),
          mono: await mp3.encode({ channels: [mono], sampleRate: SAMPLE_RATE }, STEM_BITRATES.mono, { length }),
        };
        abort.signal.throwIfAborted();
        setProgress({ step: "uploading", ...at });
        for (const [variant, body] of Object.entries(files)) {
          const response = await fetch(`/api/stems/${begun.stemIds[i]}?variant=${variant}`, {
            method: "PUT",
            body,
            signal: abort.signal,
          });
          if (!response.ok) throw new UploadError((await uploadProblem(response)) ?? t("errors.uploadFailed"));
        }
      }
      abort.signal.throwIfAborted();
      const finished = await finishStemUploadAction(bandId, setId);
      if (finished?.error) throw new UploadError(finished.error);
      router.refresh();
      onClose();
    } catch (e) {
      if (setId) await cancelStemUploadAction(bandId, setId).catch(() => {});
      else if (mixId) await discardStemMixAction(bandId, mixId).catch(() => {});
      if (!abort.signal.aborted) setError(e instanceof UploadError ? e.message : t("errors.uploadFailed"));
      setProgress(null);
    } finally {
      encoder?.close();
      abortRef.current = null;
    }
  }

  const differing =
    songSec === null ? [] : rows.filter((r) => Math.abs(r.durationSec - songSec) > DURATION_TOLERANCE_SEC);

  return (
    <div className="mt-2 w-full basis-full space-y-3 rounded-lg border border-border bg-surface-muted p-3">
      <div>
        <h3 className="text-sm font-semibold text-foreground">{t("upload.title")}</h3>
        <p className="mt-0.5 text-xs text-muted">{t("upload.hint")}</p>
        {!fileId && <p className="mt-0.5 text-xs text-muted">{t("upload.mixHint")}</p>}
        {existing && <p className="mt-1 text-xs text-foreground">{t("upload.replaces", existing)}</p>}
      </div>
      <input
        type="file"
        multiple
        accept=".mp3,.wav,.flac,.ogg,.m4a,audio/*"
        aria-label={t("upload.choose")}
        disabled={busy}
        onChange={(e) => {
          const files = [...(e.target.files ?? [])];
          e.target.value = "";
          if (files.length > 0) void addFiles(files);
        }}
        className="block w-full text-sm text-foreground file:mr-3 file:rounded-lg file:border-0 file:bg-surface file:px-3 file:py-2 file:text-sm file:font-medium file:text-foreground hover:file:bg-border"
      />
      {rows.length > 0 && (
        <ul className="divide-y divide-border">
          {rows.map((row) => (
            <li key={row.key} className="flex flex-wrap items-center gap-2 py-2">
              <p className="min-w-0 flex-1 basis-full truncate text-xs text-muted sm:basis-40" title={row.file.name}>
                {row.file.name} · {formatDuration(row.durationSec)}
              </p>
              <Select
                value={row.role}
                disabled={busy}
                aria-label={t("upload.roleFor", { filename: row.file.name })}
                onChange={(e) => update(row.key, { role: e.target.value as StemRole })}
                className="min-w-0 flex-1 basis-28"
              >
                {STEM_ROLES.map((role) => (
                  <option key={role} value={role}>
                    {t(`roles.${role}`)}
                  </option>
                ))}
              </Select>
              <Input
                value={row.name}
                maxLength={MAX_STEM_NAME_LENGTH}
                disabled={busy}
                placeholder={t("upload.namePlaceholder")}
                aria-label={t("upload.nameFor", { filename: row.file.name })}
                onChange={(e) => update(row.key, { name: e.target.value })}
                className="min-w-0 flex-1 basis-32"
              />
              <button
                type="button"
                disabled={busy}
                aria-label={t("upload.removeRow", { filename: row.file.name })}
                onClick={() => setRows((current) => current.filter((r) => r.key !== row.key))}
                className="cursor-pointer rounded-lg p-2 text-muted hover:text-danger disabled:opacity-50"
              >
                <Trash2 className="h-4 w-4" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}
      {differing.length > 0 && songSec !== null && (
        <p className="text-xs text-warning">
          {t("upload.durationDiffers", {
            names: differing.map((r) => r.file.name).join(", "),
            duration: formatDuration(songSec),
          })}
        </p>
      )}
      {progress && (
        <p role="status" className="text-sm text-foreground">
          {t(`upload.progress.${progress.step}`, { current: progress.current, total: progress.total })}
        </p>
      )}
      <FieldError>{error ?? undefined}</FieldError>
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" disabled={busy || rows.length === 0} onClick={() => void submit()}>
          <Upload className="h-4 w-4" />
          {t("upload.submit")}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="secondary"
          onClick={() => (abortRef.current ? abortRef.current.abort() : onClose())}
        >
          <X className="h-4 w-4" />
          {t("upload.cancel")}
        </Button>
      </div>
    </div>
  );
}
