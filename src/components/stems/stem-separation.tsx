"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Scissors, Trash2, X } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { ModelLicenseNote } from "@/components/stems/model-license-note";
import { SeparatedStems } from "@/components/stems/separated-stems";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { FieldError } from "@/components/ui/input";
import {
  deleteStemModel,
  loadStemModel,
  ModelChecksumError,
  modelSize,
  STEM_MODEL_IDS,
  STEM_MODELS,
  storedStemModels,
  type StemModelId,
} from "@/lib/stem-models";
import {
  checkGpu,
  MAX_SEPARATION_MINUTES,
  SEPARATION_SAMPLE_RATE,
  separateStems,
  type GpuSupport,
  type SeparatedTrack,
} from "@/lib/stem-separation";

const BYTES_PER_MB = 1_000_000;

type Progress = { step: "reading" | "downloading" | "preparing" | "separating"; current: number; total: number };
type Result = { model: StemModelId; song: AudioBuffer; tracks: SeparatedTrack[] };

/** Trennseite: Modell waehlen, auf dem eigenen Geraet trennen, vorhoeren, fuer die Band speichern. */
export function StemSeparation({
  models,
  bandId,
  fileId,
  title,
  songHref,
  practiceHref,
  existing,
  canDownload,
}: {
  /** Fuer die Band freigegebene Modelle, mindestens eines. */
  models: StemModelId[];
  bandId: string;
  fileId: string;
  title: string;
  songHref: string;
  practiceHref: string;
  /** Vorhandene Spuren des Songs, die beim Speichern ersetzt werden. */
  existing: { count: number; filename: string } | null;
  canDownload: boolean;
}) {
  const t = useTranslations("stems.separate");
  const tUpload = useTranslations("stems.upload");
  const format = useFormatter();
  const [gpu, setGpu] = useState<GpuSupport | null>(null);
  const [stored, setStored] = useState<StemModelId[]>([]);
  const [model, setModel] = useState<StemModelId>(models[0]);
  const [accepted, setAccepted] = useState(false);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const busy = progress !== null;

  useEffect(() => {
    let current = true;
    void checkGpu().then(async (support) => {
      const inBrowser = typeof support === "object" ? await storedStemModels().catch(() => []) : [];
      if (!current) return;
      setStored(inBrowser);
      if (typeof support === "object" && !support.f16) {
        setModel((id) => (STEM_MODELS[id].needsF16 ? (models.find((m) => !STEM_MODELS[m].needsF16) ?? id) : id));
      }
      setGpu(support);
    });
    return () => {
      current = false;
      abortRef.current?.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- nur einmal beim Oeffnen
  }, []);

  useEffect(() => {
    if (!busy) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [busy]);

  const megabytes = (bytes: number) => format.number(Math.round(bytes / BYTES_PER_MB));

  async function separate() {
    const abort = new AbortController();
    abortRef.current = abort;
    const { signal } = abort;
    setError(null);
    setProgress({ step: "reading", current: 0, total: 0 });
    let failure = t("errors.fileUnreadable");
    try {
      const response = await fetch(`/api/song-files/${fileId}`, { signal });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const song = await new OfflineAudioContext(2, 1, SEPARATION_SAMPLE_RATE).decodeAudioData(
        await response.arrayBuffer()
      );
      signal.throwIfAborted();
      if (song.duration > MAX_SEPARATION_MINUTES * 60) {
        failure = t("errors.tooLong", { minutes: MAX_SEPARATION_MINUTES });
        throw new Error("too long");
      }

      failure = t("errors.downloadFailed");
      const total = modelSize(model);
      const isStored = stored.includes(model);
      if (!isStored) setProgress({ step: "downloading", current: 0, total });
      const files = await loadStemModel(model, signal, (loaded) => {
        if (!isStored && !signal.aborted) setProgress({ step: "downloading", current: loaded, total });
      });
      setStored(await storedStemModels());

      failure = t("errors.separationFailed");
      setProgress({ step: "preparing", current: 0, total: 1 });
      const tracks = await separateStems(song, model, files, signal, setProgress);
      setResult({ model, song, tracks });
    } catch (e) {
      // Ein Fehler beendet auch die uebrigen Downloads.
      const cancelled = signal.aborted;
      abort.abort();
      if (!cancelled) setError(e instanceof ModelChecksumError ? t("errors.checksum") : failure);
    } finally {
      setProgress(null);
      abortRef.current = null;
    }
  }

  async function removeModel(id: StemModelId) {
    if (!confirm(t("deleteModelConfirm", { size: megabytes(modelSize(id)) }))) return;
    await deleteStemModel(id);
    setStored(await storedStemModels());
  }

  if (gpu === null) return <p className="text-sm text-muted">{t("checking")}</p>;

  if (typeof gpu === "string") {
    return (
      <Card>
        <p className="text-sm text-foreground">{t(gpu)}</p>
        <p className="mt-2 text-sm text-muted">{t("uploadInstead")}</p>
        <Link href={songHref} className="mt-3 inline-block text-sm text-primary hover:underline">
          {t("backToSong")}
        </Link>
      </Card>
    );
  }

  if (result) {
    return (
      <SeparatedStems
        bandId={bandId}
        fileId={fileId}
        title={title}
        practiceHref={practiceHref}
        existing={existing}
        canDownload={canDownload}
        model={result.model}
        song={result.song}
        tracks={result.tracks}
        onDiscard={() => setResult(null)}
      />
    );
  }

  const needsDownload = !stored.includes(model);
  const supported = (id: StemModelId) => gpu.f16 || !STEM_MODELS[id].needsF16;
  const usable = (id: StemModelId) => models.includes(id) && supported(id);
  // Gesperrte Modelle nur, solange sie im Browser liegen: zum Loeschen.
  const listed = STEM_MODEL_IDS.filter((id) => models.includes(id) || stored.includes(id));

  return (
    <Card className="space-y-4">
      <p className="text-sm text-muted">{t("intro")}</p>
      {existing && <p className="text-sm text-foreground">{tUpload("replaces", existing)}</p>}

      <fieldset disabled={busy} className="space-y-2">
        <legend className="mb-1 text-sm font-medium text-foreground">{t("model")}</legend>
        {listed.map((id) => (
          <div key={id} className="flex items-start gap-3 rounded-lg border border-border p-3">
            <input
              type="radio"
              id={`model-${id}`}
              name="model"
              checked={model === id}
              disabled={!usable(id)}
              onChange={() => {
                setModel(id);
                // Quelle und Lizenzhinweis unterscheiden sich je Modell.
                setAccepted(false);
              }}
              className="mt-1 accent-primary"
            />
            <label htmlFor={`model-${id}`} className="min-w-0 flex-1 text-sm">
              <span className="font-medium text-foreground">{t(`models.${id}.label`)}</span>
              <span className="block text-xs text-muted">{t(`models.${id}.description`)}</span>
              <span className="block text-xs text-muted">
                {!models.includes(id)
                  ? t("notAllowed")
                  : supported(id)
                    ? t(stored.includes(id) ? "stored" : "notStored", { size: megabytes(modelSize(id)) })
                    : t("needsF16")}
              </span>
            </label>
            {stored.includes(id) && (
              <button
                type="button"
                onClick={() => void removeModel(id)}
                aria-label={t("deleteModel", { name: t(`models.${id}.label`) })}
                title={t("deleteModel", { name: t(`models.${id}.label`) })}
                className="cursor-pointer rounded-lg p-2 text-muted hover:text-danger disabled:opacity-50"
              >
                <Trash2 className="h-4 w-4" aria-hidden />
              </button>
            )}
          </div>
        ))}
      </fieldset>

      <div className="space-y-2 rounded-lg bg-surface-muted p-3 text-sm text-muted">
        <p>
          <ModelLicenseNote />
        </p>
        <p>
          {t.rich("source", {
            size: megabytes(modelSize(model)),
            link: (text) => (
              <a
                href={STEM_MODELS[model].page}
                target="_blank"
                rel="noopener noreferrer"
                className="text-primary hover:underline"
              >
                {text}
              </a>
            ),
          })}
        </p>
        {needsDownload && (
          <label className="flex items-start gap-2 text-foreground">
            <input
              type="checkbox"
              checked={accepted}
              disabled={busy}
              onChange={(e) => setAccepted(e.target.checked)}
              className="mt-1 accent-primary"
            />
            {t("accept")}
          </label>
        )}
      </div>

      {progress && (
        <div>
          <p role="status" className="text-sm text-foreground">
            {progress.step === "downloading"
              ? t("progress.downloading", { current: megabytes(progress.current), total: megabytes(progress.total) })
              : t(`progress.${progress.step}`, { current: progress.current, total: progress.total })}
          </p>
          <progress
            aria-label={t("progressLabel")}
            className="mt-1 w-full accent-primary"
            max={1}
            value={progress.total > 0 ? progress.current / progress.total : undefined}
          />
          <p className="text-xs text-muted">{t("keepOpen")}</p>
        </div>
      )}
      <FieldError>{error ?? undefined}</FieldError>
      <div className="flex flex-wrap gap-2">
        <Button type="button" disabled={busy || !usable(model) || (needsDownload && !accepted)} onClick={() => void separate()}>
          <Scissors className="h-4 w-4" />
          {t(needsDownload ? "downloadAndSeparate" : "separate")}
        </Button>
        {busy && (
          <Button type="button" variant="secondary" onClick={() => abortRef.current?.abort()}>
            <X className="h-4 w-4" />
            {tUpload("cancel")}
          </Button>
        )}
      </div>
    </Card>
  );
}
