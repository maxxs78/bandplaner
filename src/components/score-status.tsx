"use client";

import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { scoreMismatch } from "@/lib/score/playback";
import type { useStageScores } from "@/components/use-stage-scores";
import type { StageScore } from "@/lib/score/stage-score";
import type { Meter } from "@/lib/metronome";

/** Ladestand und Hinweise zur Notendatei: fehlendes Schlagzeug, abweichendes Tempo oder Taktart. */
export function ScoreStatus({
  loader,
  score,
  song,
  meter,
  drumsWanted,
}: {
  loader: ReturnType<typeof useStageScores>;
  /** undefined = noch nicht geladen, null = nicht lesbar. */
  score: StageScore | null | undefined;
  song: { bpm: number | null; timeSignature: string | null };
  meter: Meter;
  drumsWanted: boolean;
}) {
  const t = useTranslations("stage.score");
  const mismatch = score && scoreMismatch(score.timeline, song, meter);
  return (
    <div className="space-y-1 text-xs text-muted" role="status">
      {loader.loading && (
        <p>{loader.done < loader.total ? t("loading", { done: loader.done, total: loader.total }) : t("loadingDrums")}</p>
      )}
      {!loader.loading && (loader.failed > 0 || loader.kitFailed) && (
        <div className="flex flex-wrap items-center gap-2 text-warning">
          <span>{loader.failed > 0 ? t("failed", { count: loader.failed }) : t("drumsFailed")}</span>
          <Button type="button" variant="secondary" size="sm" onClick={loader.retry}>
            {t("retry")}
          </Button>
        </div>
      )}
      {drumsWanted && score && score.timeline.drums.length === 0 && <p>{t("noDrums")}</p>}
      {mismatch?.bpm && <p className="text-warning">{t(mismatch.counting ? "otherCounting" : "otherTempo", mismatch.bpm)}</p>}
      {mismatch?.timeSignature && <p className="text-warning">{t("otherTimeSignature", mismatch.timeSignature)}</p>}
    </div>
  );
}
