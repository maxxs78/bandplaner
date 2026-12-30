"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Pause, Play, Save, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { SegmentedSwitch, TrackMixRow, useSpaceKey } from "@/components/practice/practice-controls";
import { StemDownload } from "@/components/practice/stem-download";
import { Button, buttonClassName } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { FieldError } from "@/components/ui/input";
import { createMp3Encoder } from "@/lib/mp3-encoder";
import { audibleLevels, type TrackMix } from "@/lib/stem-audio";
import type { StemModelId } from "@/lib/stem-models";
import type { SeparatedTrack } from "@/lib/stem-separation";
import { StemUploadError, uploadStemSet } from "@/lib/stem-upload-client";
import { useSyncedPlayback } from "@/lib/use-synced-playback";

type Row = SeparatedTrack & { mix: TrackMix };
type Progress = { step: "converting" | "uploading"; current: number; total: number };

function clock(sec: number) {
  return `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, "0")}`;
}

/** Ergebnis der Trennung: vorhoeren, leere Spuren loeschen, herunterladen, fuer die Band speichern. */
export function SeparatedStems({
  bandId,
  fileId,
  title,
  practiceHref,
  existing,
  canDownload,
  model,
  song,
  tracks,
  onDiscard,
}: {
  bandId: string;
  fileId: string;
  title: string;
  practiceHref: string;
  existing: { count: number; filename: string } | null;
  canDownload: boolean;
  model: StemModelId;
  song: AudioBuffer;
  tracks: SeparatedTrack[];
  onDiscard: () => void;
}) {
  const t = useTranslations("stems.separate");
  const tStems = useTranslations("stems");
  const tPractice = useTranslations("practice");
  const router = useRouter();
  const [rows, setRows] = useState<Row[]>(() =>
    tracks.map((track) => ({ ...track, mix: { volume: 1, mute: false, solo: false } }))
  );
  const [view, setView] = useState<"original" | "stems">("stems");
  const [askEmpty, setAskEmpty] = useState(() => tracks.some((track) => track.empty));
  const [progress, setProgress] = useState<Progress | null>(null);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const busy = progress !== null;

  const buffers = useMemo(() => [song, ...rows.map((row) => row.buffer)], [song, rows]);
  const levels = useMemo(() => {
    const audible = audibleLevels(rows.map((row) => row.mix));
    return view === "original" ? [1, ...audible.map(() => 0)] : [0, ...audible];
  }, [rows, view]);
  const { playing, position, duration, toggle, seek } = useSyncedPlayback(buffers, levels);
  useSpaceKey(true, toggle);

  useEffect(() => () => abortRef.current?.abort(), []);

  // Das Ergebnis liegt nur in diesem Tab.
  useEffect(() => {
    if (saved) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [saved]);

  const label = (role: string) => tStems(`roles.${role}`);
  const emptyNames = rows.filter((row) => row.empty).map((row) => label(row.role));

  function changeMix(role: string, change: Partial<TrackMix>) {
    setRows((current) => current.map((row) => (row.role === role ? { ...row, mix: { ...row.mix, ...change } } : row)));
  }

  async function save() {
    if (existing && !confirm(tStems("upload.replaceConfirm", existing))) return;
    setError(null);
    const abort = new AbortController();
    abortRef.current = abort;
    setProgress({ step: "converting", current: 1, total: rows.length });
    const encoder = createMp3Encoder();
    abort.signal.addEventListener("abort", () => encoder.close());
    try {
      await uploadStemSet({
        bandId,
        fileId,
        durationSec: song.duration,
        stems: rows.map(({ role, buffer }) => ({ role, name: "", load: () => buffer })),
        model,
        encoder,
        signal: abort.signal,
        onProgress: setProgress,
      });
      setSaved(true);
      router.refresh();
    } catch (e) {
      if (!abort.signal.aborted) {
        setError((e instanceof StemUploadError && e.message) || tStems("errors.uploadFailed"));
      }
    } finally {
      encoder.close();
      setProgress(null);
      abortRef.current = null;
    }
  }

  return (
    <Card className="space-y-4">
      {askEmpty && (
        <div role="status" className="rounded-lg border border-primary p-3">
          <p className="text-sm text-foreground">
            {t("empty.question", { count: emptyNames.length, names: emptyNames.join(", ") })}
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              onClick={() => {
                setRows((current) => current.filter((row) => !row.empty));
                setAskEmpty(false);
              }}
            >
              {t("empty.delete")}
            </Button>
            <Button type="button" size="sm" variant="secondary" onClick={() => setAskEmpty(false)}>
              {t("empty.keep")}
            </Button>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" size="sm" onClick={toggle}>
          {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
          {tPractice(playing ? "pause" : "play")}
        </Button>
        <SegmentedSwitch
          label={tStems("mode")}
          options={[
            { value: "original", label: t("original") },
            { value: "stems", label: tStems("multi") },
          ]}
          value={view}
          onChange={setView}
        />
        <span className="text-sm tabular-nums text-muted">
          {clock(position)} / {clock(duration)}
        </span>
      </div>
      <input
        type="range"
        min={0}
        max={duration}
        step={0.01}
        value={position}
        aria-label={t("position")}
        aria-valuetext={clock(position)}
        onChange={(e) => seek(Number(e.target.value))}
        className="w-full accent-primary"
      />
      <ul className="divide-y divide-border">
        {rows.map((row) => (
          <TrackMixRow
            key={row.role}
            name={label(row.role)}
            mix={row.mix}
            maxVolume={1}
            disabled={view === "original"}
            onChange={(change) => changeMix(row.role, change)}
          />
        ))}
      </ul>

      {canDownload && (
        <StemDownload
          title={title}
          stems={rows.map((row) => ({ id: row.role, label: label(row.role) }))}
          mix={rows.map((row) => row.mix)}
          source={{ buffers: buffers.slice(1), lead: 0, durationSec: duration, mono: false }}
          separated
        />
      )}

      <div className="space-y-2 border-t border-border pt-4">
        <p role="status" className="text-sm text-muted">
          {progress
            ? tStems(`upload.progress.${progress.step}`, { current: progress.current, total: progress.total })
            : t(saved ? "saved" : "notSaved")}
        </p>
        <FieldError>{error ?? undefined}</FieldError>
        <div className="flex flex-wrap gap-2">
          {saved ? (
            <Link href={practiceHref} className={buttonClassName()}>
              {t("openPractice")}
            </Link>
          ) : (
            <Button type="button" disabled={busy || askEmpty} onClick={() => void save()}>
              <Save className="h-4 w-4" />
              {t("save")}
            </Button>
          )}
          {busy ? (
            <Button type="button" variant="secondary" onClick={() => abortRef.current?.abort()}>
              <X className="h-4 w-4" />
              {tStems("upload.cancel")}
            </Button>
          ) : (
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                if (saved || confirm(t("discardConfirm"))) onDiscard();
              }}
            >
              {t(saved ? "again" : "discard")}
            </Button>
          )}
        </div>
      </div>
    </Card>
  );
}
