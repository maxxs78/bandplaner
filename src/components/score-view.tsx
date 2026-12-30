"use client";

import { useEffect, useRef, useState, type InputHTMLAttributes } from "react";
import Link from "next/link";
import { ArrowLeft, Pause, Play, Repeat, SkipBack, SlidersHorizontal, Timer, X } from "lucide-react";
import { useTranslations } from "next-intl";
import clsx from "clsx";
import { Button } from "@/components/ui/button";
import { Label, Select } from "@/components/ui/input";
import { keySemitoneDiff, transposeKey } from "@/lib/music-key";
import { createScoreEngine } from "@/lib/score/alphatab-engine";
import type {
  ScoreBarRange,
  ScoreDisplay,
  ScoreEngine,
  ScoreInfo,
  ScoreLayout,
  ScorePosition,
  ScoreSource,
  ScoreTrack,
  ScoreView as View,
} from "@/lib/score/engine";

// Wie im Uebungsmodus.
const MIN_SPEED = 0.5;
const MAX_SPEED = 1.5;
const MAX_SEMITONES = 12;
const ZOOMS = [0.7, 0.85, 1, 1.25, 1.5];
const VIEWS: View[] = ["both", "tabs", "notes"];
const LAYOUTS: ScoreLayout[] = ["page", "horizontal"];
const SOURCES: ScoreSource[] = ["audio", "both", "synth"];
const SOUND_PACKS = {
  simple: "/vendor/alphatab/soundfont/sonivox.sf3",
  standard: "/vendor/alphatab/soundfont/default.sf3",
} as const;
type SoundPack = keyof typeof SOUND_PACKS;

const PREFS_KEY = "bandplaner-score";
type Prefs = ScoreDisplay & { soundPack: SoundPack };

function readPrefs(): Prefs {
  let stored: Partial<Prefs> = {};
  try {
    stored = JSON.parse(localStorage.getItem(PREFS_KEY) ?? "{}") ?? {};
  } catch {
    // Nicht verfuegbar oder unlesbar - es gelten die Standardwerte.
  }
  return {
    view: VIEWS.find((v) => v === stored.view) ?? "both",
    layout: LAYOUTS.find((l) => l === stored.layout) ?? "page",
    zoom: ZOOMS.find((z) => z === stored.zoom) ?? (window.innerWidth < 640 ? 0.85 : 1),
    soundPack: stored.soundPack === "simple" ? "simple" : "standard",
  };
}

function formatTime(ms: number) {
  const seconds = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

async function fetchBytes(url: string, signal: AbortSignal) {
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return new Uint8Array(await response.arrayBuffer());
}

/** Beschrifteter Regler; ein Klick auf den Wert stellt den Normalwert wieder her. */
function SliderField({
  id,
  label,
  valueText,
  resetLabel,
  onReset,
  ...input
}: {
  id: string;
  label: string;
  valueText: string;
  resetLabel: string;
  /** Fehlt, solange der Normalwert eingestellt ist. */
  onReset?: () => void;
} & Omit<InputHTMLAttributes<HTMLInputElement>, "id" | "type">) {
  return (
    <div className="min-w-32 max-w-72 flex-1">
      <div className="flex items-center justify-between gap-2 text-xs">
        <label htmlFor={id} className="font-medium text-foreground">
          {label}
        </label>
        <button
          type="button"
          disabled={!onReset}
          onClick={onReset}
          title={onReset && resetLabel}
          className="tabular-nums text-muted enabled:cursor-pointer enabled:text-primary enabled:underline"
        >
          {valueText}
        </button>
      </div>
      <input id={id} type="range" aria-valuetext={valueText} className="w-full accent-primary disabled:opacity-50" {...input} />
    </div>
  );
}

type Mix = { volume: number; mute: boolean; solo: boolean };
const DEFAULT_MIX: Mix = { volume: 1, mute: false, solo: false };

export function ScoreView({
  fileUrl,
  filename,
  songTitle,
  songKey,
  playedKey,
  backHref,
}: {
  fileUrl: string;
  filename: string;
  songTitle: string;
  songKey: string | null;
  playedKey: string | null;
  backHref: string;
}) {
  const t = useTranslations("score");
  const scoreRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [engine, setEngine] = useState<ScoreEngine | null>(null);
  const [info, setInfo] = useState<ScoreInfo | null>(null);
  const [error, setError] = useState<"load" | "unreadable" | null>(null);
  const [rendered, setRendered] = useState(false);
  const [track, setTrack] = useState(0);
  const [ready, setReady] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [position, setPosition] = useState<ScorePosition>({ timeMs: 0, endMs: 0, tick: 0, endTick: 1 });
  const [dragTick, setDragTick] = useState<number | null>(null);
  const [prefs, setPrefs] = useState(readPrefs);
  const [soundState, setSoundState] = useState<"loading" | "ready" | "error">("loading");
  const [source, setSource] = useState<ScoreSource>("synth");
  const [speed, setSpeed] = useState(1);
  const [pitch, setPitch] = useState(0);
  const [pitchFailed, setPitchFailed] = useState(false);
  const [metronome, setMetronome] = useState(false);
  const [countIn, setCountIn] = useState(false);
  const [loop, setLoop] = useState(false);
  const [range, setRange] = useState<ScoreBarRange | null>(null);
  const [audioVolume, setAudioVolume] = useState(1);
  const [mix, setMix] = useState<Record<number, Mix>>({});
  const [panelOpen, setPanelOpen] = useState(false);
  const initialDisplay = useRef(prefs);

  useEffect(() => {
    const abort = new AbortController();
    let created: ScoreEngine | null = null;
    (async () => {
      try {
        const [bytes, next] = await Promise.all([
          fetchBytes(fileUrl, abort.signal),
          createScoreEngine(
            { score: scoreRef.current!, scroll: scrollRef.current! },
            {
              onReady: setReady,
              onPlaying: setPlaying,
              onPosition: setPosition,
              onRange: setRange,
              onRendered: () => setRendered(true),
              onError: (e) => console.error("[score]", e),
            }
          ).then((e) => {
            // Seite schon wieder verlassen, waehrend die Bibliothek lud.
            if (abort.signal.aborted) e.destroy();
            else created = e;
            return e;
          }),
        ]);
        if (abort.signal.aborted) return;
        try {
          const loaded = next.load(bytes, initialDisplay.current);
          setInfo(loaded.info);
          setTrack(loaded.track);
          setSource(loaded.info.hasAudio ? "audio" : "synth");
          setEngine(next);
        } catch (e) {
          console.error("[score]", e);
          setError("unreadable");
        }
      } catch (e) {
        if (abort.signal.aborted) return;
        console.error("[score]", e);
        setError("load");
      }
    })();
    return () => {
      abort.abort();
      created?.destroy();
    };
  }, [fileUrl]);

  // Klangpaket erst laden, wenn kuenstliche Klaenge gebraucht werden.
  const needsSynth = source !== "audio";
  useEffect(() => {
    if (!engine || !needsSynth) return;
    const abort = new AbortController();
    fetchBytes(SOUND_PACKS[prefs.soundPack], abort.signal).then(
      (bytes) => {
        if (abort.signal.aborted) return;
        engine.setSoundFont(bytes);
        setSoundState("ready");
      },
      (e) => {
        if (abort.signal.aborted) return;
        console.error("[score]", e);
        setSoundState("error");
      }
    );
    return () => abort.abort();
  }, [engine, needsSynth, prefs.soundPack]);

  // Leertaste: Wiedergabe, ausser ein Bedienelement hat den Fokus.
  useEffect(() => {
    if (!engine || !ready) return;
    function handleKeyDown(e: KeyboardEvent) {
      if (e.code !== "Space" || e.repeat || (e.target as HTMLElement).closest("button, a, input, select")) return;
      e.preventDefault();
      engine!.playPause();
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [engine, ready]);

  function changePrefs(change: Partial<Prefs>) {
    const next = { ...prefs, ...change };
    setPrefs(next);
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify(next));
    } catch {
      // Nicht verfuegbar - die Auswahl gilt dann nur bis zum Verlassen der Seite.
    }
    if (change.soundPack) setSoundState("loading");
    else engine?.setDisplay(next);
  }

  function changeMix(index: number, change: Partial<Mix>) {
    setMix((prev) => ({ ...prev, [index]: { ...(prev[index] ?? DEFAULT_MIX), ...change } }));
    if (change.volume !== undefined) engine?.setTrackVolume(index, change.volume);
    if (change.mute !== undefined) engine?.setTrackMute(index, change.mute);
    if (change.solo !== undefined) engine?.setTrackSolo(index, change.solo);
  }

  function changeSource(next: ScoreSource) {
    if (next === source) return;
    setSource(next);
    engine?.setSource(next);
  }

  function changeSpeed(next: number) {
    setSpeed(next);
    engine?.setSpeed(next);
  }

  function changePitch(next: number) {
    setPitch(next);
    setPitchFailed(false);
    engine?.setPitch(next).catch((e) => {
      console.error("[score]", e);
      setPitchFailed(true);
    });
  }

  /** Haelt die Reihenfolge ein: Der jeweils andere Wert rueckt noetigenfalls mit. */
  function changeRange(change: Partial<ScoreBarRange>) {
    const current = range ?? { from: 1, to: info?.bars ?? 1 };
    const next =
      change.from !== undefined
        ? { from: change.from, to: Math.max(change.from, current.to) }
        : { from: Math.min(change.to!, current.from), to: change.to! };
    setRange(next);
    engine?.setRange(next);
  }

  const trackName = (item: ScoreTrack) => item.name || t("trackNumber", { number: item.index + 1 });
  function describe(item: ScoreTrack) {
    if (item.kind === "percussion") return t("percussion");
    if (item.kind === "notes") return t("noTabs");
    const parts = [t("strings", { count: item.strings }), item.tuning];
    if (item.capo > 0) parts.push(t("capo", { fret: item.capo }));
    return parts.join(" · ");
  }

  const currentTrack = info?.tracks[track];
  const pitchAvailable = source === "synth" || Boolean(engine?.canShiftAudio);
  const shownPitch = pitchAvailable ? pitch : 0;
  const shiftedKey = shownPitch !== 0 && songKey ? transposeKey(songKey, shownPitch) : null;
  const playedKeyDiff = songKey && playedKey ? keySemitoneDiff(songKey, playedKey) : null;
  const heading = info?.title ? [info.title, info.artist].filter(Boolean).join(" – ") : songTitle;
  const toggleClass = (on: boolean) => clsx(on && "border-primary bg-primary/15 text-primary");

  return (
    <div className="flex h-dvh flex-col bg-background">
      <header className="flex items-center gap-3 border-b border-border bg-surface px-3 py-2">
        <Link
          href={backHref}
          className="flex shrink-0 items-center gap-1.5 text-sm text-muted hover:text-foreground"
        >
          <ArrowLeft className="h-5 w-5" aria-hidden />
          <span className="sr-only sm:not-sr-only">{t("back")}</span>
        </Link>
        <h1 className="min-w-0 flex-1 truncate font-semibold text-foreground" title={filename}>
          {heading}
        </h1>
        {info && (
          <Select
            aria-label={t("track")}
            value={track}
            onChange={(e) => {
              const index = Number(e.target.value);
              setTrack(index);
              engine?.showTrack(index);
            }}
            className="max-w-[45%] sm:max-w-64"
          >
            {info.tracks.map((item) => (
              <option key={item.index} value={item.index}>
                {trackName(item)}
              </option>
            ))}
          </Select>
        )}
      </header>

      {/* Notenblatt bleibt auch im dunklen Design hell, wie Papier. */}
      <div ref={scrollRef} className="score-paper relative isolate min-h-0 flex-1 overflow-auto bg-white text-black">
        {!rendered && !error && (
          <p role="status" className="p-6 text-center text-sm text-neutral-600">
            {t("loading")}
          </p>
        )}
        {error && (
          <p role="alert" className="p-6 text-center text-sm font-medium text-red-700">
            {t(error === "load" ? "loadError" : "unreadable")}
          </p>
        )}
        <div ref={scoreRef} />
      </div>

      {info && panelOpen && (
        <section
          id="score-panel"
          aria-label={t("panel")}
          className="max-h-[50dvh] overflow-y-auto border-t border-border bg-surface px-3 py-3"
        >
          <div className="mx-auto max-w-4xl space-y-4">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div>
                <Label htmlFor="score-view">{t("view")}</Label>
                <Select
                  id="score-view"
                  value={currentTrack?.kind === "tabs" ? prefs.view : "notes"}
                  disabled={currentTrack?.kind !== "tabs"}
                  onChange={(e) => changePrefs({ view: e.target.value as View })}
                >
                  {VIEWS.map((v) => (
                    <option key={v} value={v}>
                      {t(`views.${v}`)}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <Label htmlFor="score-zoom">{t("zoom")}</Label>
                <Select
                  id="score-zoom"
                  value={prefs.zoom}
                  onChange={(e) => changePrefs({ zoom: Number(e.target.value) })}
                >
                  {ZOOMS.map((z) => (
                    <option key={z} value={z}>
                      {Math.round(z * 100)} %
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <Label htmlFor="score-layout">{t("layout")}</Label>
                <Select
                  id="score-layout"
                  value={prefs.layout}
                  onChange={(e) => changePrefs({ layout: e.target.value as ScoreLayout })}
                >
                  {LAYOUTS.map((l) => (
                    <option key={l} value={l}>
                      {t(`layouts.${l}`)}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <Label htmlFor="score-sound">{t("soundPack")}</Label>
                <Select
                  id="score-sound"
                  value={prefs.soundPack}
                  disabled={!needsSynth}
                  onChange={(e) => changePrefs({ soundPack: e.target.value as SoundPack })}
                >
                  <option value="simple">{t("soundPacks.simple")}</option>
                  <option value="standard">{t("soundPacks.standard")}</option>
                </Select>
              </div>
            </div>

            {info.hasAudio && source !== "synth" && (
              <div>
                <Label htmlFor="score-audio-volume">{t("audioVolume")}</Label>
                <input
                  id="score-audio-volume"
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={audioVolume}
                  onChange={(e) => {
                    const volume = Number(e.target.value);
                    setAudioVolume(volume);
                    engine?.setAudioVolume(volume);
                  }}
                  className="h-9 w-full accent-primary"
                />
                <p className="text-xs text-muted">{t(`sourceHints.${source}`)}</p>
              </div>
            )}

            <div>
              <h2 className="text-sm font-semibold text-foreground">{t("mixer")}</h2>
              <ul className="mt-1 divide-y divide-border">
                {info.tracks.map((item) => {
                  const values = mix[item.index] ?? DEFAULT_MIX;
                  const name = trackName(item);
                  return (
                    <li key={item.index} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
                      <div className="min-w-0 flex-1 basis-40">
                        <p className="truncate text-sm font-medium text-foreground">{name}</p>
                        <p className="truncate text-xs text-muted">{describe(item)}</p>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={1.5}
                        step={0.05}
                        value={values.volume}
                        disabled={!needsSynth}
                        aria-label={t("volumeOf", { name })}
                        onChange={(e) => changeMix(item.index, { volume: Number(e.target.value) })}
                        className="h-9 min-w-24 flex-1 accent-primary disabled:opacity-50"
                      />
                      <div className="flex gap-2">
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          disabled={!needsSynth}
                          aria-pressed={values.mute}
                          aria-label={t("muteOf", { name })}
                          className={toggleClass(values.mute)}
                          onClick={() => changeMix(item.index, { mute: !values.mute })}
                        >
                          {t("mute")}
                        </Button>
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          disabled={!needsSynth}
                          aria-pressed={values.solo}
                          aria-label={t("soloOf", { name })}
                          className={toggleClass(values.solo)}
                          onClick={() => changeMix(item.index, { solo: !values.solo })}
                        >
                          {t("solo")}
                        </Button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
            <p className="text-xs text-muted">{t("help")}</p>
          </div>
        </section>
      )}

      {info && (
        <footer className="border-t border-border bg-surface px-3 py-2">
          <div className="flex items-center gap-3">
            <span className="w-10 shrink-0 text-right text-xs tabular-nums text-muted">
              {formatTime(position.timeMs)}
            </span>
            <input
              type="range"
              min={0}
              max={position.endTick}
              value={dragTick ?? position.tick}
              disabled={!ready}
              aria-label={t("position")}
              aria-valuetext={`${formatTime(position.timeMs)} / ${formatTime(position.endMs)}`}
              onChange={(e) => {
                const tick = Number(e.target.value);
                setDragTick(tick);
                engine?.seek(tick);
              }}
              onPointerUp={() => setDragTick(null)}
              onKeyUp={() => setDragTick(null)}
              onBlur={() => setDragTick(null)}
              className="min-w-0 flex-1 accent-primary"
            />
            <span className="w-10 shrink-0 text-xs tabular-nums text-muted">{formatTime(position.endMs)}</span>
          </div>
          <div className="mt-1.5 flex flex-wrap items-center justify-center gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={!ready}
              aria-label={t("toStart")}
              title={t("toStart")}
              onClick={() => engine?.toStart()}
            >
              <SkipBack className="h-4 w-4" />
            </Button>
            <Button type="button" size="sm" disabled={!ready} onClick={() => engine?.playPause()}>
              {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
              {t(playing ? "pause" : "play")}
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={!needsSynth}
              aria-pressed={metronome}
              className={toggleClass(metronome)}
              onClick={() => {
                setMetronome(!metronome);
                engine?.setMetronome(!metronome);
              }}
            >
              <Timer className="h-4 w-4" />
              <span className="sr-only sm:not-sr-only">{t("metronome")}</span>
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={source !== "synth"}
              aria-pressed={countIn}
              className={toggleClass(countIn)}
              onClick={() => {
                setCountIn(!countIn);
                engine?.setCountIn(!countIn);
              }}
            >
              {t("countIn")}
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              aria-pressed={loop}
              title={t("loopHint")}
              className={toggleClass(loop)}
              onClick={() => {
                setLoop(!loop);
                engine?.setLoop(!loop);
              }}
            >
              <Repeat className="h-4 w-4" />
              <span className="sr-only sm:not-sr-only">{t("loop")}</span>
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              aria-expanded={panelOpen}
              aria-controls="score-panel"
              className={toggleClass(panelOpen)}
              onClick={() => setPanelOpen(!panelOpen)}
            >
              {panelOpen ? <X className="h-4 w-4" /> : <SlidersHorizontal className="h-4 w-4" />}
              <span className="sr-only sm:not-sr-only">{t("panel")}</span>
            </Button>
          </div>
          <div className="mt-1.5 flex flex-wrap items-center justify-center gap-x-5 gap-y-1.5">
            {info.hasAudio && (
              <div role="group" aria-label={t("source")} className="flex rounded-lg border border-border p-0.5">
                {SOURCES.map((s) => (
                  <button
                    key={s}
                    type="button"
                    aria-pressed={source === s}
                    onClick={() => changeSource(s)}
                    className={clsx(
                      "cursor-pointer rounded-md px-3 py-1 text-sm font-medium transition",
                      source === s ? "bg-primary text-primary-foreground" : "text-muted hover:text-foreground"
                    )}
                  >
                    {t(`sources.${s}`)}
                  </button>
                ))}
              </div>
            )}
            <div className="flex min-w-64 max-w-xl flex-1 justify-center gap-5">
              <SliderField
                id="score-speed"
                label={t("speed")}
                valueText={`${Math.round(speed * 100)} %`}
                resetLabel={t("reset")}
                onReset={speed === 1 ? undefined : () => changeSpeed(1)}
                min={MIN_SPEED * 100}
                max={MAX_SPEED * 100}
                step={5}
                value={Math.round(speed * 100)}
                onChange={(e) => changeSpeed(Number(e.target.value) / 100)}
              />
              <SliderField
                id="score-pitch"
                label={t("pitch")}
                valueText={[t("semitones", { value: shownPitch > 0 ? `+${shownPitch}` : `${shownPitch}` }), shiftedKey]
                  .filter(Boolean)
                  .join(" · ")}
                resetLabel={t("reset")}
                onReset={shownPitch === 0 ? undefined : () => changePitch(0)}
                min={-MAX_SEMITONES}
                max={MAX_SEMITONES}
                step={1}
                value={shownPitch}
                disabled={!pitchAvailable}
                onChange={(e) => changePitch(Number(e.target.value))}
              />
            </div>
            {pitchAvailable && playedKeyDiff !== null && playedKeyDiff !== 0 && pitch !== playedKeyDiff && (
              <Button type="button" variant="ghost" size="sm" onClick={() => changePitch(playedKeyDiff)}>
                {t("toPlayedKey", { key: playedKey! })}
              </Button>
            )}
          </div>
          {(!pitchAvailable || pitchFailed) && (
            <p className={clsx("mt-1 text-center text-xs", pitchFailed ? "text-danger" : "text-muted")}>
              {t(pitchFailed ? "pitchFailed" : "pitchNeedsHttps")}
            </p>
          )}
          {loop && (
            <div className="mt-1.5 flex flex-wrap items-center justify-center gap-2 text-sm text-muted">
              {(["from", "to"] as const).map((edge) => (
                <label key={edge} className="flex items-center gap-2">
                  <span className="whitespace-nowrap">{t(edge === "from" ? "loopFrom" : "loopTo")}</span>
                  <Select
                    value={range?.[edge] ?? (edge === "from" ? 1 : info.bars)}
                    disabled={!ready}
                    onChange={(e) => changeRange({ [edge]: Number(e.target.value) })}
                  >
                    {Array.from({ length: info.bars }, (_, i) => (
                      <option key={i} value={i + 1}>
                        {i + 1}
                      </option>
                    ))}
                  </Select>
                </label>
              ))}
              {range && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setRange(null);
                    engine?.setRange(null);
                  }}
                >
                  {t("loopAll")}
                </Button>
              )}
            </div>
          )}
          {needsSynth && soundState !== "ready" && (
            <p
              role={soundState === "error" ? "alert" : "status"}
              className={clsx("mt-1.5 text-center text-xs", soundState === "error" ? "text-danger" : "text-muted")}
            >
              {t(soundState === "error" ? "soundError" : "soundLoading")}
            </p>
          )}
        </footer>
      )}
    </div>
  );
}
