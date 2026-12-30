"use client";

import { useEffect, useEffectEvent, useMemo, useRef, useState, useTransition, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Hand, Minus, Pause, Play, Plus, Redo2, Undo2 } from "lucide-react";
import clsx from "clsx";
import { useFormatter, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/input";
import { SyncTimeline, type SyncTimelineHandle } from "@/components/practice/sync-timeline";
import type { ScoreEngine } from "@/lib/score/engine";
import {
  canDecodeRecording,
  decodeRecording,
  detailPeaks,
  hasSound,
  seekMedia,
  soundRange,
} from "@/lib/score/recording-audio";
import {
  barGrid,
  guessAnchors,
  moveAnchor,
  setAnchor,
  shiftAnchors,
  sortedAnchors,
  syncedBarTimes,
  tapTarget,
  type Anchors,
  type BarGrid,
  type SyncPoints,
} from "@/lib/score/sync";
import { TICKS_PER_QUARTER } from "@/lib/score/timeline";

type State = { anchors: Anchors; steady: boolean; /** Noch von niemandem geprueft. */ guessed: boolean };

/** Zwei Antipper in so kurzer Zeit sind ein Versehen. */
const TAP_GAP_MS = 200;
const SHIFTS = [-50, -10, 10, 50];

/** Synchronisiert eine Aufnahme mit den Noten: Zeitleiste, Taktmarken im Notenblatt und Antippen. */
export function SyncEditor({
  engine,
  media,
  recording,
  initial,
  barNumbers,
  ready,
  playing,
  pins,
  renderCount,
  controls,
  onSave,
  onClose,
}: {
  engine: ScoreEngine;
  media: HTMLMediaElement;
  recording: { filename: string; url: string; size: number };
  initial: SyncPoints | null;
  /** Taktnummern wie im Notenblatt. */
  barNumbers: string[];
  ready: boolean;
  playing: boolean;
  /** Ebene ueber dem Notenbild fuer die Taktmarken. */
  pins: HTMLElement | null;
  /** Aendert sich, sobald die Noten neu gezeichnet sind. */
  renderCount: number;
  /** Tonquelle, Metronom und Tempo. */
  controls: ReactNode;
  onSave: (points: SyncPoints, grid: BarGrid) => Promise<string | undefined>;
  onClose: () => void;
}) {
  const t = useTranslations("score.sync");
  const tPractice = useTranslations("practice");
  const format = useFormatter();
  const bars = useMemo(() => engine.playedBars(), [engine]);
  const [state, setState] = useState<State>(() => ({
    anchors: new Map(initial?.anchors),
    steady: initial?.steady ?? false,
    guessed: false,
  }));
  const [undo, setUndo] = useState<State[]>([]);
  const [redo, setRedo] = useState<State[]>([]);
  const [selected, setSelected] = useState<number | null>(null);
  const [durationMs, setDurationMs] = useState(0);
  const [peaks, setPeaks] = useState<Float32Array | null>(null);
  const [wave, setWave] = useState<"loading" | "ready" | "missing" | "silent" | "unplayable">("loading");
  const [tapBar, setTapBar] = useState(0);
  const [saving, startSaving] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const timeline = useRef<SyncTimelineHandle>(null);
  const lastTap = useRef<{ bar: number | null; at: number }>({ bar: null, at: 0 });
  const nudged = useRef({ bar: -1, at: 0 });

  const { anchors, steady, guessed } = state;
  const points = useMemo<SyncPoints>(() => ({ anchors: sortedAnchors(anchors), steady }), [anchors, steady]);
  const times = useMemo(() => syncedBarTimes(bars, points), [bars, points]);

  useEffect(() => engine.updateSync(points), [engine, points]);

  /** Aendert die Punkte; "step" legt vorher einen Schritt fuer "Rueckgaengig" an. */
  function change(next: Partial<State>, step = true) {
    if (step) {
      setUndo((list) => [...list, state]);
      setRedo([]);
    }
    setState({ ...state, guessed: false, ...next });
  }

  function travel(from: State[], setFrom: (list: State[]) => void, to: State[], setTo: (list: State[]) => void) {
    const target = from[from.length - 1];
    if (!target) return;
    setFrom(from.slice(0, -1));
    setTo([...to, state]);
    setState(target);
    lastTap.current.bar = null;
  }
  const undoStep = () => travel(undo, setUndo, redo, setRedo);
  const redoStep = () => travel(redo, setRedo, undo, setUndo);

  // Laenge und Wellenform lesen; ohne gespeicherte Punkte daraus Anfang und Ende schaetzen.
  useEffect(() => {
    const abort = new AbortController();
    (async () => {
      if (media.readyState < HTMLMediaElement.HAVE_METADATA) {
        const loaded = await new Promise<boolean>((resolve) => {
          media.addEventListener("loadedmetadata", () => resolve(true), { once: true, signal: abort.signal });
          media.addEventListener("error", () => resolve(false), { once: true, signal: abort.signal });
          if (media.error) resolve(false);
        });
        if (!loaded) return setWave("unplayable");
      }
      const length = Number.isFinite(media.duration) ? media.duration * 1000 : 0;
      setDurationMs(length);
      let found: Float32Array | null = null;
      if (canDecodeRecording(recording.size)) {
        try {
          const response = await fetch(recording.url, { signal: abort.signal, cache: "no-store" });
          if (!response.ok) throw new Error(`HTTP ${response.status}`);
          found = detailPeaks(await decodeRecording(await response.arrayBuffer()));
        } catch (e) {
          if (abort.signal.aborted) return;
          console.warn("[sync]", e);
        }
      }
      if (abort.signal.aborted) return;
      setPeaks(found);
      setWave(found ? "ready" : hasSound(media) ? "missing" : "silent");
      const sound = found ? soundRange(found) : { from: 0, to: length };
      // Wer schon Punkte gesetzt hat, behaelt sie.
      setState((now) => (now.anchors.size > 0 ? now : { ...now, anchors: guessAnchors(bars, sound), guessed: true }));
    })();
    return () => abort.abort();
  }, [media, recording.url, recording.size, bars]);

  // Welcher Takt beim naechsten Antippen gemeint ist, haengt von der laufenden Stelle ab.
  const target = () =>
    tapTarget(times, media.currentTime * 1000, guessed ? 0 : anchors.size, lastTap.current.bar);
  const updateTapBar = useEffectEvent(() => setTapBar(target()));
  useEffect(() => {
    const id = window.setInterval(() => updateTapBar(), 100);
    return () => window.clearInterval(id);
  }, []);

  function tap() {
    const now = performance.now();
    if (!ready || now - lastTap.current.at < TAP_GAP_MS) return;
    const bar = target();
    // Eine reine Schaetzung wird beim ersten Antippen verworfen.
    change({ anchors: setAnchor(guessed ? new Map() : anchors, bar, media.currentTime * 1000) });
    lastTap.current = { bar, at: now };
  }

  function seek(ms: number) {
    lastTap.current.bar = null;
    seekMedia(media, ms);
  }

  function select(bar: number) {
    setSelected(bar);
    seek(anchors.get(bar) ?? times[bar]);
  }

  function toggle(bar: number) {
    const next = new Map(anchors);
    if (next.delete(bar)) change({ anchors: next });
    else change({ anchors: setAnchor(anchors, bar, times[bar]) });
    setSelected(bar);
  }

  function nudge(bar: number, by: number) {
    const now = performance.now();
    // Eine schnelle Folge ist ein Schritt fuer "Rueckgaengig".
    const step = nudged.current.bar !== bar || now - nudged.current.at > 1000;
    nudged.current = { bar, at: now };
    setSelected(bar);
    change({ anchors: moveAnchor(anchors, bar, (anchors.get(bar) ?? times[bar]) + by) }, step);
  }

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      const key = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && !e.altKey && (key === "z" || key === "y")) {
        e.preventDefault();
        if (key === "y" || e.shiftKey) redoStep();
        else undoStep();
      } else if (key === "t" && !e.repeat && !e.ctrlKey && !e.altKey && !e.metaKey) {
        if (!(e.target as HTMLElement).closest("select, input:not([type=range])")) tap();
      }
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  });

  const dirty = undo.length > 0 || guessed;
  useEffect(() => {
    if (undo.length === 0) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [undo.length]);

  const barName = (bar: number) => {
    if (bar >= bars.length) return t("end");
    const { index, pass } = bars[bar];
    const number = barNumbers[index];
    return pass > 0 ? t("barPass", { bar: number, pass: pass + 1 }) : t("bar", { bar: number });
  };
  const seconds = (ms: number) =>
    format.number(ms / 1000, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const markName = (bar: number) =>
    t(anchors.has(bar) ? "markSet" : "mark", { name: barName(bar), time: seconds(anchors.get(bar) ?? times[bar]) });

  let bpm: number | null = null;
  if (points.anchors.length > 1) {
    const tickAt = (bar: number) => (bar < bars.length ? bars[bar].startTick : bars[bars.length - 1].endTick);
    const [first, last] = [points.anchors[0], points.anchors[points.anchors.length - 1]];
    bpm = ((tickAt(last[0]) - tickAt(first[0])) / TICKS_PER_QUARTER / (last[1] - first[1])) * 60000;
  }
  const info = [
    selected !== null && times[selected] !== undefined && `${markName(selected)}.`,
    wave === "loading"
      ? t("waveLoading")
      : guessed
        ? t("guessed")
        : anchors.size === 0
          ? t("noPoints")
          : t("pointCount", { count: anchors.size }) +
            (bpm ? ` ${t("averageBpm", { bpm: format.number(bpm, { maximumFractionDigits: 1 }) })}` : ""),
    wave === "missing" && t("noWaveform"),
  ].filter(Boolean);

  function save() {
    setError(null);
    startSaving(async () => {
      setError((await onSave(points, barGrid(bars, times))) ?? null);
    });
  }

  const small = "shrink-0";
  return (
    <section aria-label={t("title")} className="border-t border-border bg-surface px-3 py-2">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <h2 className="min-w-0 flex-1 basis-48 truncate text-sm font-semibold text-foreground">
          {t("titleFor", { filename: recording.filename })}
        </h2>
        <label className="flex items-center gap-2 text-xs text-muted">
          <span className="whitespace-nowrap">{t("course")}</span>
          <Select value={steady ? "steady" : "follow"} onChange={(e) => change({ steady: e.target.value === "steady" })}>
            <option value="follow">{t("follow")}</option>
            <option value="steady">{t("steady")}</option>
          </Select>
        </label>
        <div className="flex gap-2">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={saving}
            onClick={() => {
              if (undo.length === 0 || confirm(t("discardConfirm"))) onClose();
            }}
          >
            {t("cancel")}
          </Button>
          <Button type="button" size="sm" disabled={saving || !dirty || anchors.size === 0} onClick={save}>
            {t(saving ? "saving" : "save")}
          </Button>
        </div>
      </div>
      {error && (
        <p role="alert" className="mt-1 text-sm text-danger">
          {error}
        </p>
      )}
      {(wave === "silent" || wave === "unplayable") && (
        <p role="alert" className="mt-1 text-sm text-danger">
          {t(wave === "silent" ? "noSound" : "unplayable")}
        </p>
      )}

      <div className="mt-2 flex items-center gap-2 overflow-x-auto p-0.5 sm:flex-wrap sm:overflow-visible">
        <Button type="button" size="sm" className={small} disabled={!ready} onClick={() => engine.playPause()}>
          {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
          {tPractice(playing ? "pause" : "play")}
        </Button>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          className={clsx(small, "min-w-52 touch-manipulation")}
          disabled={!ready}
          // Beim Druecken, nicht erst beim Loslassen.
          onPointerDown={(e) => e.button === 0 && tap()}
          onClick={(e) => e.detail === 0 && tap()}
        >
          <Hand className="h-4 w-4" />
          {t("tap", { bar: barName(tapBar) })}
        </Button>
        <Button type="button" variant="secondary" size="sm" className={small} disabled={undo.length === 0} aria-label={t("undo")} title={t("undo")} onClick={undoStep}>
          <Undo2 className="h-4 w-4" />
        </Button>
        <Button type="button" variant="secondary" size="sm" className={small} disabled={redo.length === 0} aria-label={t("redo")} title={t("redo")} onClick={redoStep}>
          <Redo2 className="h-4 w-4" />
        </Button>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          className={small}
          disabled={wave === "loading" || durationMs === 0}
          title={t("autoTitle")}
          onClick={() =>
            change({ anchors: guessAnchors(bars, peaks ? soundRange(peaks) : { from: 0, to: durationMs }), guessed: true })
          }
        >
          {t("auto")}
        </Button>
        <Button type="button" variant="secondary" size="sm" className={small} disabled={anchors.size === 0} onClick={() => change({ anchors: new Map() })}>
          {t("clear")}
        </Button>
        <div role="group" aria-label={t("shiftAll")} className="flex shrink-0 items-center gap-1">
          <span className="text-xs text-muted">{t("shiftAll")}</span>
          {SHIFTS.map((by) => (
            <Button key={by} type="button" variant="secondary" size="sm" onClick={() => change({ anchors: shiftAnchors(anchors, by) })}>
              {by > 0 ? `+${by}` : `−${-by}`}
            </Button>
          ))}
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <Button type="button" variant="secondary" size="sm" aria-label={t("zoomOut")} title={t("zoomOut")} onClick={() => timeline.current?.zoomBy(1 / 1.5)}>
            <Minus className="h-4 w-4" />
          </Button>
          <Button type="button" variant="secondary" size="sm" title={t("zoomFitTitle")} onClick={() => timeline.current?.zoomToFit()}>
            {t("zoomFit")}
          </Button>
          <Button type="button" variant="secondary" size="sm" aria-label={t("zoomIn")} title={t("zoomIn")} onClick={() => timeline.current?.zoomBy(1.5)}>
            <Plus className="h-4 w-4" />
          </Button>
        </div>
        {controls}
      </div>

      <div className="mt-2">
        <SyncTimeline
          ref={timeline}
          media={media}
          times={times}
          anchors={anchors}
          selected={selected}
          peaks={peaks}
          durationMs={durationMs}
          label={t("timeline")}
          markName={markName}
          markLabel={(bar) => (bar < bars.length ? barNumbers[bars[bar].index] : t("end"))}
          onSeek={seek}
          onSelect={select}
          onToggle={toggle}
          onMoveStart={() => change({})}
          onMove={(bar, ms) => {
            setSelected(bar);
            lastTap.current.bar = null;
            change({ anchors: moveAnchor(anchors, bar, ms) }, false);
          }}
          onNudge={nudge}
        />
      </div>
      <p role="status" className="mt-1 text-xs text-muted">
        {info.join(" ")}
      </p>
      <p className="mt-0.5 hidden text-xs text-muted sm:block">{t("help")}</p>

      {pins &&
        createPortal(
          <SyncPins
            key={renderCount}
            engine={engine}
            barNumbers={barNumbers}
            passes={(index) => bars.flatMap((b, i) => (b.index === index ? [i] : []))}
            anchors={anchors}
            selected={selected}
            onSelect={(bar) => {
              select(bar);
              timeline.current?.reveal(anchors.get(bar) ?? times[bar]);
            }}
            onToggle={toggle}
          />,
          pins
        )}
    </section>
  );
}

/** Taktnummern ueber den gezeichneten Takten, bei Sync-Punkten ausgefuellt. */
function SyncPins({
  engine,
  barNumbers,
  passes,
  anchors,
  selected,
  onSelect,
  onToggle,
}: {
  engine: ScoreEngine;
  barNumbers: string[];
  /** Alle gespielten Stellen eines Takts im Notenbild. */
  passes: (index: number) => number[];
  anchors: Anchors;
  selected: number | null;
  onSelect: (bar: number) => void;
  onToggle: (bar: number) => void;
}) {
  const t = useTranslations("score.sync");
  const boxes = useMemo(() => engine.barBoxes(), [engine]);
  return boxes.map(({ index, x, y }) => {
    const list = passes(index);
    if (list.length === 0) return null; // wird nie gespielt
    const chosen = selected === null ? -1 : list.indexOf(selected);
    const fixed = list.some((bar) => anchors.has(bar));
    return (
      <button
        key={index}
        type="button"
        aria-label={t(fixed ? "pinSet" : "pin", { bar: barNumbers[index] })}
        title={`${t(list.length > 1 ? "pinHintRepeat" : "pinHint")}`}
        style={{ left: x + 2, top: Math.max(0, y - 40) }}
        className={clsx(
          "absolute z-[1001] h-5 min-w-6 cursor-pointer rounded-full border px-1.5 font-sans text-[11px] font-semibold leading-[18px]",
          fixed ? "border-primary bg-primary text-primary-foreground" : "border-border bg-surface text-muted",
          chosen >= 0 && "outline-2 outline-offset-1 outline-foreground"
        )}
        onClick={(e) => {
          // Ein Doppelklick beginnt mit einem Klick, der den Takt bereits auswaehlt.
          if (e.detail > 1) {
            if (e.detail === 2 && selected !== null && chosen >= 0) onToggle(selected);
          } else onSelect(list[(chosen + 1) % list.length]);
        }}
      >
        {barNumbers[index]}
        {list.length > 1 && chosen >= 0 && ` · ${chosen + 1}.`}
      </button>
    );
  });
}
