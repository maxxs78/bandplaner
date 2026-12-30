"use client";

import { useMemo, useRef, useState, useTransition } from "react";
import { Minus, Play, Plus, RotateCcw, Save, Square } from "lucide-react";
import { useTranslations } from "next-intl";
import clsx from "clsx";
import { Button } from "@/components/ui/button";
import { Input, Label, Select } from "@/components/ui/input";
import {
  MAX_BPM,
  MIN_BPM,
  SUBDIVISIONS,
  addTap,
  isValidBpm,
  nextBeatLevel,
  resolveMeter,
  toStoredClickSettings,
  type ClickBeatUnit,
} from "@/lib/metronome";
import { useMetronome, useMetronomePrefs } from "@/components/use-metronome";
import { StageMetronomeLink } from "@/components/stage-metronome-link";
import { MetronomeDeviceSettings } from "@/components/metronome-device-settings";
import { DrumSettings } from "@/components/drum-settings";
import { ScorePosition } from "@/components/score-position";
import { ScoreStatus } from "@/components/score-status";
import { useStageScores } from "@/components/use-stage-scores";
import { beatQuarters } from "@/lib/score/timeline";
import { countingFactor, scoreBpm } from "@/lib/score/playback";

export type SongMetronomeSettings = {
  bpm: number | null;
  clickPattern: string | null;
  clickSubdivision: number | null;
  clickBeatUnit: string | null;
};

export function SongMetronome({
  timeSignature,
  countInBeats,
  stored,
  canSave,
  stageHref,
  scoreUrl,
  saveAction,
}: {
  timeSignature: string | null;
  countInBeats: number | null;
  stored: SongMetronomeSettings;
  /** Darf die Person die Einstellungen fuer die Band speichern? */
  canSave: boolean;
  stageHref: string;
  /** Notendatei, deren Schlagzeug statt des Klicks klingen kann. */
  scoreUrl: string | null;
  saveAction: (settings: SongMetronomeSettings) => Promise<{ error?: string } | undefined>;
}) {
  const t = useTranslations("songs.metronome");
  const [prefs, updatePrefs] = useMetronomePrefs();
  // Nur lokal Geaendertes; alles andere folgt den gespeicherten Songdaten.
  const [draft, setDraft] = useState<Partial<SongMetronomeSettings>>({});
  const [bpmText, setBpmText] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [savePending, startSave] = useTransition();
  const tapsRef = useRef<number[]>([]);

  const settings = { ...stored, ...draft };
  const { bpm, clickPattern, clickSubdivision, clickBeatUnit } = settings;
  const meter = useMemo(
    () => resolveMeter({ timeSignature, clickPattern, clickSubdivision, clickBeatUnit }),
    [timeSignature, clickPattern, clickSubdivision, clickBeatUnit]
  );
  const bpmValid = isValidBpm(bpm);

  const drumsWanted = scoreUrl !== null && prefs.drumMode !== "click";
  const loader = useStageScores(scoreUrl ? [scoreUrl] : [], { enabled: drumsWanted, drums: drumsWanted });
  const score = scoreUrl ? loader.scores[scoreUrl] : null;
  const timeline = drumsWanted && score && score.timeline.drums.length > 0 ? score.timeline : null;
  const { kit } = loader;
  const playedSignature = timeSignature ?? timeline?.timeSignature ?? null;
  // Vom gespeicherten Tempo aus, damit langsameres Ueben die Zaehlweise nicht umschaltet.
  const quarters =
    beatQuarters(playedSignature, meter) *
    (timeline ? countingFactor(timeline, stored.bpm, playedSignature, meter) : 1);
  const playback = useMemo(
    () => (timeline ? { timeline, kit, beatQuarters: quarters } : null),
    [timeline, kit, quarters]
  );
  // Ohne Tempo am Song gilt das der Datei.
  const playedBpm = bpm ?? (timeline && scoreBpm(timeline, playedSignature, meter));

  const normalized = toStoredClickSettings({ timeSignature, clickPattern, clickSubdivision, clickBeatUnit });
  const normalizedStored = toStoredClickSettings({ timeSignature, ...stored });
  const dirty =
    bpm !== stored.bpm ||
    normalized.clickPattern !== normalizedStored.clickPattern ||
    normalized.clickSubdivision !== normalizedStored.clickSubdivision ||
    normalized.clickBeatUnit !== normalizedStored.clickBeatUnit;

  const { ready, running, visible, failed, start, stop } = useMetronome({
    bpm: playedBpm,
    meter,
    countInBeats,
    prefs,
    score: playback,
  });
  const message = error ?? (failed ? t("audioError") : null);

  function change(patch: Partial<SongMetronomeSettings>) {
    setError(null);
    setDraft((current) => ({ ...current, ...patch }));
  }

  function setBpm(value: number) {
    setBpmText(null);
    change({ bpm: Math.max(MIN_BPM, Math.min(MAX_BPM, Math.round(value))) });
  }

  function commitBpmText() {
    if (bpmText === null) return;
    const value = Number(bpmText);
    if (bpmText.trim() !== "" && Number.isFinite(value)) setBpm(value);
    else setBpmText(null);
  }

  function handleTap(timeStamp: number) {
    const result = addTap(tapsRef.current, timeStamp);
    tapsRef.current = result.taps;
    if (result.bpm !== null) setBpm(result.bpm);
  }

  function handleReset() {
    setDraft({});
    setBpmText(null);
    setError(null);
  }

  function handleSave() {
    startSave(async () => {
      try {
        const result = await saveAction({ bpm, ...normalized });
        setError(result?.error ?? null);
      } catch {
        setError(t("saveError"));
      }
    });
  }

  const levelName = (level: number) =>
    level === 2 ? t("levelAccent") : level === 1 ? t("levelNormal") : t("levelMute");

  return (
    <div className="mt-3 space-y-4">
      {bpm === null ? (
        <p className="text-sm text-muted">
          {playedBpm === null ? t("noTempo") : t("tempoFromScore", { bpm: playedBpm })}
        </p>
      ) : (
        !bpmValid && <p className="text-sm text-danger">{t("invalidTempo", { min: MIN_BPM, max: MAX_BPM })}</p>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <Button onClick={() => (running ? stop() : start())} disabled={!running && !ready}>
          {running ? <Square className="h-4 w-4" /> : <Play className="h-4 w-4" />}
          {running ? t("stop") : t("start")}
        </Button>
        <div className="flex items-center gap-1">
          <Button
            variant="secondary"
            size="sm"
            aria-label={t("slower")}
            disabled={!bpmValid || bpm <= MIN_BPM}
            onClick={() => bpm !== null && setBpm(bpm - 1)}
          >
            <Minus className="h-4 w-4" />
          </Button>
          <div className="w-20">
            <Input
              type="number"
              inputMode="numeric"
              min={MIN_BPM}
              max={MAX_BPM}
              aria-label={t("tempo")}
              className="text-center font-semibold"
              value={bpmText ?? bpm ?? ""}
              onChange={(e) => setBpmText(e.target.value)}
              onBlur={commitBpmText}
              onKeyDown={(e) => e.key === "Enter" && commitBpmText()}
            />
          </div>
          <Button
            variant="secondary"
            size="sm"
            aria-label={t("faster")}
            disabled={!bpmValid || bpm >= MAX_BPM}
            onClick={() => bpm !== null && setBpm(bpm + 1)}
          >
            <Plus className="h-4 w-4" />
          </Button>
          <span className="ml-1 text-sm text-muted">BPM</span>
        </div>
        <Button
          variant="secondary"
          size="sm"
          // Beim Druecken statt beim Loslassen messen; click deckt die Tastatur ab.
          onPointerDown={(e) => handleTap(e.timeStamp)}
          onClick={(e) => e.detail === 0 && handleTap(e.timeStamp)}
          className="touch-manipulation select-none"
        >
          {t("tap")}
        </Button>
        <Button
          variant="secondary"
          size="sm"
          aria-label={t("half")}
          title={t("half")}
          disabled={!bpmValid || bpm / 2 < MIN_BPM}
          onClick={() => bpm !== null && setBpm(bpm / 2)}
        >
          ½×
        </Button>
        <Button
          variant="secondary"
          size="sm"
          aria-label={t("double")}
          title={t("double")}
          disabled={!bpmValid || bpm * 2 > MAX_BPM}
          onClick={() => bpm !== null && setBpm(bpm * 2)}
        >
          2×
        </Button>
      </div>

      {timeline && visible?.bar !== undefined && (
        <ScorePosition timeline={timeline} bar={visible.bar} className="flex flex-wrap gap-x-3 text-sm text-muted" />
      )}

      <div>
        <p className={clsx("mb-2 text-sm", meter.timeSignatureStatus === "ok" ? "text-foreground" : "text-warning")}>
          {meter.timeSignatureStatus === "ok"
            ? t("timeSignature", { value: timeSignature ?? "" })
            : meter.timeSignatureStatus === "missing"
              ? t("timeSignatureMissing")
              : t("timeSignatureInvalid", { value: timeSignature ?? "" })}
        </p>
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label={t("pattern")}>
          {meter.pattern.map((level, i) => {
            const active =
              visible !== null && (visible.bar !== undefined ? visible.beat : visible.beat % meter.beats) === i;
            return (
              <button
                key={i}
                type="button"
                aria-label={t("beatLabel", { beat: i + 1, level: levelName(level) })}
                title={levelName(level)}
                onClick={() =>
                  change({
                    clickPattern: meter.pattern.map((l, j) => (j === i ? nextBeatLevel(l) : l)).join(""),
                  })
                }
                className={clsx(
                  "flex h-10 w-10 cursor-pointer items-center justify-center border-2 text-sm font-semibold",
                  // Betonung auch an der Form erkennbar, nicht nur an der Farbe.
                  level === 2 ? "rounded-md border-primary" : "rounded-full",
                  level === 1 && "border-border",
                  level === 0 && "border-dashed border-border",
                  active
                    ? "bg-primary text-primary-foreground"
                    : level === 0
                      ? "text-muted line-through"
                      : "bg-surface-muted text-foreground"
                )}
              >
                {i + 1}
              </button>
            );
          })}
          {visible?.countIn && (
            <span className="text-sm font-medium text-primary">
              {t("countingIn", { beat: visible.beat + 1 })}
            </span>
          )}
        </div>
        <p className="mt-1.5 text-xs text-muted">{t("patternHint")}</p>
        {meter.patternMismatch && <p className="mt-1 text-xs text-warning">{t("patternMismatch")}</p>}
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <Label htmlFor="metronome-subdivision">{t("subdivision")}</Label>
          <Select
            id="metronome-subdivision"
            value={meter.subdivision}
            onChange={(e) => change({ clickSubdivision: Number(e.target.value) })}
          >
            {SUBDIVISIONS.map((n) => (
              <option key={n} value={n}>
                {t(`subdivisions.${n}`)}
              </option>
            ))}
          </Select>
        </div>
        {meter.compound && (
          <div>
            <Label htmlFor="metronome-beat-unit">{t("beatUnit")}</Label>
            <Select
              id="metronome-beat-unit"
              value={meter.beatUnit ?? ""}
              onChange={(e) =>
                // Andere Zahl an Zaehlzeiten: das bisherige Muster passt nicht mehr.
                change({ clickBeatUnit: (e.target.value || null) as ClickBeatUnit, clickPattern: null })
              }
            >
              <option value="">{t("beatUnitEighth")}</option>
              <option value="DOTTED">{t("beatUnitDotted")}</option>
            </Select>
          </div>
        )}
      </div>

      {(dirty || message) && (
        <div className="rounded-lg border border-border bg-surface-muted p-3">
          {dirty && (
            <>
              <p className="text-xs text-muted">{canSave ? t("unsaved") : t("unsavedReadOnly")}</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {canSave && (
                  <Button
                    size="sm"
                    onClick={handleSave}
                    disabled={savePending || (bpm !== null && !bpmValid)}
                  >
                    <Save className="h-4 w-4" />
                    {savePending ? t("saving") : t("save")}
                  </Button>
                )}
                <Button variant="ghost" size="sm" onClick={handleReset} disabled={savePending}>
                  <RotateCcw className="h-4 w-4" />
                  {t("reset")}
                </Button>
              </div>
            </>
          )}
          {message && (
            <p role="alert" className="mt-1 text-sm text-danger">
              {message}
            </p>
          )}
        </div>
      )}

      {scoreUrl && (
        <div className="space-y-2 border-t border-border pt-3">
          <DrumSettings prefs={prefs} onChange={updatePrefs} />
          {drumsWanted && (
            <ScoreStatus loader={loader} score={score} song={{ bpm, timeSignature }} meter={meter} drumsWanted />
          )}
        </div>
      )}

      <StageMetronomeLink href={stageHref} />

      <details className="border-t border-border pt-3">
        <summary className="cursor-pointer text-sm font-medium text-foreground">{t("deviceSettings")}</summary>
        <p className="mt-1 text-xs text-muted">{t("deviceHint")}</p>
        <div className="mt-3">
          <MetronomeDeviceSettings prefs={prefs} onChange={updatePrefs} />
        </div>
      </details>
    </div>
  );
}
