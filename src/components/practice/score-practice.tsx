"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { SlidersHorizontal, Timer, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useTheme } from "next-themes";
import clsx from "clsx";
import {
  ControlBar,
  SavedSections,
  SegmentedSwitch,
  StaircaseSettings,
  TrackMixRow,
  toggleClass,
  useSpaceKey,
  useStaircase,
  type ActionResult,
} from "@/components/practice/practice-controls";
import { PracticeShell, type PracticeSong } from "@/components/practice/practice-shell";
import { RecordingList, type PracticeRecording } from "@/components/practice/recording-list";
import { SyncEditor } from "@/components/practice/sync-editor";
import { VideoFrame } from "@/components/practice/video-frame";
import { Waveform } from "@/components/practice/waveform";
import { Button } from "@/components/ui/button";
import { useWakeLock } from "@/components/use-wake-lock";
import { Label, Select } from "@/components/ui/input";
import { createScoreEngine } from "@/lib/score/alphatab-engine";
import { SOUND_PACKS } from "@/lib/score/alphatab-library";
import type {
  ScoreBarRange,
  ScoreDisplay,
  ScoreEngine,
  ScoreHeaderKind,
  ScoreHeaderLine,
  ScoreInfo,
  ScoreLayout,
  ScorePosition,
  ScoreSource,
  ScoreTrack,
  ScoreView as View,
} from "@/lib/score/engine";
import { canDecodeRecording, decodeRecording } from "@/lib/score/recording-audio";
import type { BarGrid, SyncPoints } from "@/lib/score/sync";
import type { TrackMix } from "@/lib/stem-audio";
import { computePeaks } from "@/lib/waveform";

const ZOOMS = [0.7, 0.85, 1, 1.25, 1.5];
const VIEWS: View[] = ["both", "tabs", "notes"];
const LAYOUTS: ScoreLayout[] = ["page", "horizontal"];
const SOURCES: ScoreSource[] = ["audio", "both", "synth"];
/** Tempo beim Synchronisieren. */
const SYNC_SPEEDS = [0.5, 0.75, 1];
const NO_POINTS: SyncPoints = { anchors: [], steady: false };
type SoundPack = keyof typeof SOUND_PACKS;

const PREFS_KEY = "bandplaner-score";
type Prefs = Omit<ScoreDisplay, "dark"> & {
  soundPack: SoundPack;
  waveform: boolean;
  /** Notenblatt auch im dunklen Design hell. */
  lightPaper: boolean;
};

function readPrefs(highSounds: boolean): Prefs {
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
    soundPack:
      stored.soundPack === "simple" || (stored.soundPack === "high" && highSounds) ? stored.soundPack : "standard",
    waveform: stored.waveform === true,
    lightPaper: stored.lightPaper === true,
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

const HEADER_SIZES: Record<ScoreHeaderKind, string> = {
  title: "text-[2em]/tight",
  subtitle: "text-[1.25em]/snug",
  artist: "text-[1.25em]/snug",
  album: "text-[1.25em]/snug",
  words: "text-[1em]/snug",
  music: "text-[1em]/snug",
};
const HEADER_ALIGN = { left: "text-left", center: "text-center", right: "ml-auto text-right" };

/** Titel und Angaben ueber den Noten; passen Text und Musik nicht nebeneinander, stehen sie untereinander. */
function ScoreHeader({ lines, zoom }: { lines: ScoreHeaderLine[]; zoom: number }) {
  if (lines.length === 0) return null;
  const isCredit = (line: ScoreHeaderLine) => line.kind === "words" || line.kind === "music";
  const render = (line: ScoreHeaderLine) => (
    <p key={line.kind} className={clsx("min-w-0 break-words", HEADER_SIZES[line.kind], HEADER_ALIGN[line.align])}>
      {line.text}
    </p>
  );
  return (
    <div className="px-9 pt-8 font-serif" style={{ fontSize: `${zoom}rem` }}>
      {lines.filter((line) => !isCredit(line)).map(render)}
      <div className="mt-1 flex flex-wrap justify-between gap-x-8 gap-y-1">{lines.filter(isCredit).map(render)}</div>
    </div>
  );
}

const DEFAULT_MIX: TrackMix = { volume: 1, mute: false, solo: false };

type Section = {
  id: string;
  name: string;
  startBar: number | null;
  endBar: number | null;
  canDelete: boolean;
};

/** Gewaehlte Audio- oder Videodatei; "take" ist bei jeder Wahl neu, weil das Medienelement nur einmal taugt. */
type ActiveRecording = { id: string; take: number; syncing: boolean };

/** Uebungsmodus fuer Notendateien: Notenbild, Aufnahme und/oder MIDI-Klaenge. */
export function ScorePractice({
  song,
  fileId,
  fileUrl,
  sections,
  recordings,
  openRecording,
  openSync = false,
  countInBeats,
  highSounds,
  saveSectionAction,
  deleteSectionAction,
  saveSyncAction,
  deleteSyncAction,
}: {
  song: PracticeSong;
  fileId: string;
  fileUrl: string;
  sections: Section[];
  /** Audio- und Videodateien des Songs. */
  recordings: PracticeRecording[];
  /** Mit dieser Aufnahme beginnen, bei openSync gleich im Synchronisieren. */
  openRecording?: string;
  openSync?: boolean;
  /** Zaehlzeiten des Vorzaehlers (Song.countInBeats), null = ein Takt. */
  countInBeats: number | null;
  /** Klangpaket "Hohe Qualitaet" liegt auf dem Server. */
  highSounds: boolean;
  saveSectionAction: (input: { name: string; startBar: number; endBar: number }) => Promise<ActionResult>;
  deleteSectionAction: (id: string) => Promise<ActionResult>;
  saveSyncAction: (recordingId: string, input: SyncPoints & { grid: BarGrid }) => Promise<ActionResult>;
  deleteSyncAction: (recordingId: string) => Promise<ActionResult>;
}) {
  const t = useTranslations("score");
  const tPractice = useTranslations("practice");
  const scoreRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [engine, setEngine] = useState<ScoreEngine | null>(null);
  const [info, setInfo] = useState<ScoreInfo | null>(null);
  const [error, setError] = useState<"load" | "unreadable" | null>(null);
  // Zaehlt mit, wie oft das Notenbild gezeichnet wurde.
  const [renderCount, setRenderCount] = useState(0);
  const [track, setTrack] = useState(0);
  const [ready, setReady] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [position, setPosition] = useState<ScorePosition>({ timeMs: 0, endMs: 0, tick: 0, endTick: 1 });
  const [dragTick, setDragTick] = useState<number | null>(null);
  const [prefs, setPrefs] = useState(() => readPrefs(highSounds));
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
  const [mix, setMix] = useState<Record<number, TrackMix>>({});
  const [panelOpen, setPanelOpen] = useState(false);
  const [wave, setWave] = useState<{ peaks: Float32Array; duration: number } | null>(null);
  const [active, setActive] = useState<ActiveRecording | null>(null);
  const [media, setMedia] = useState<HTMLMediaElement | null>(null);
  const [pins, setPins] = useState<HTMLElement | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [removing, startRemoving] = useTransition();
  const router = useRouter();
  const staircase = useStaircase();
  useWakeLock(playing);
  // Wird aus der Wiedergabe heraus aufgerufen und braucht dann den aktuellen Stand.
  const passFinished = useRef(() => {});
  useEffect(() => {
    passFinished.current = () => {
      if (!loop) return;
      const next = staircase.next(speed);
      if (next !== speed) changeSpeed(next);
    };
  });
  // Womit die Seite beginnt: gewuenschte Aufnahme, sonst die aus der Notendatei, sonst die erste synchronisierte.
  const start = useRef<(hasAudio: boolean) => void>(() => {});
  useEffect(() => {
    start.current = (hasAudio) => {
      const wanted = recordings.find((r) => r.id === openRecording);
      const syncing = Boolean(openSync && wanted?.canSync);
      const first = wanted && (syncing || wanted.points) ? wanted : hasAudio ? undefined : recordings.find((r) => r.points);
      setSource(hasAudio || first ? "audio" : "synth");
      if (first) setActive({ id: first.id, take: 0, syncing });
    };
  });
  const activeFile = active && (recordings.find((r) => r.id === active.id) ?? null);
  const syncing = Boolean(active?.syncing);
  const hasRecording = Boolean(info?.hasAudio || activeFile);

  // Gespeicherte Punkte duerfen die laufende Wiedergabe nicht neu beginnen lassen.
  const latest = useRef({ source, activeFile, countIn });
  useEffect(() => {
    latest.current = { source, activeFile, countIn };
  });
  const attached = useRef(false);
  useEffect(() => {
    if (!engine || (!media && !attached.current)) return;
    attached.current = media !== null;
    const points = latest.current.activeFile?.points ?? NO_POINTS;
    engine.setRecording(media && { media, points }, latest.current.source);
  }, [engine, media]);

  const darkTheme = useTheme().resolvedTheme === "dark";
  const dark = darkTheme && !prefs.lightPaper;
  // Was die Notenbibliothek zuletzt gezeichnet hat; neu gezeichnet wird nur bei Aenderungen.
  const shown = useRef<ScoreDisplay>({ view: prefs.view, layout: prefs.layout, zoom: prefs.zoom, dark });
  useEffect(() => {
    const { view, layout, zoom } = prefs;
    const last = shown.current;
    if (last.view === view && last.layout === layout && last.zoom === zoom && last.dark === dark) return;
    shown.current = { view, layout, zoom, dark };
    engine?.setDisplay(shown.current);
  }, [engine, prefs, dark]);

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
              onPassFinished: () => passFinished.current(),
              onRendered: () => setRenderCount((count) => count + 1),
              onError: (e) => console.error("[score]", e),
            },
            countInBeats
          ).then((e) => {
            // Seite schon wieder verlassen, waehrend die Bibliothek lud.
            if (abort.signal.aborted) e.destroy();
            else created = e;
            return e;
          }),
        ]);
        if (abort.signal.aborted) return;
        try {
          const loaded = next.load(bytes, shown.current);
          setInfo(loaded.info);
          setTrack(loaded.track);
          setEngine(next);
          start.current(loaded.info.hasAudio);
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
  }, [fileUrl, countInBeats]);

  // Klangpaket erst laden, wenn MIDI-Klaenge oder das Metronom gebraucht werden.
  const synthAudible = source !== "audio";
  const needsSynth = synthAudible || metronome;
  const loadedPack = useRef<SoundPack | null>(null);
  useEffect(() => {
    // Ein geladenes Paket behaelt die Wiedergabe auch ueber den Wechsel der Tonquelle.
    if (!engine || !needsSynth || loadedPack.current === prefs.soundPack) return;
    const abort = new AbortController();
    fetchBytes(SOUND_PACKS[prefs.soundPack], abort.signal).then(
      (bytes) => {
        if (abort.signal.aborted) return;
        engine.setSoundFont(bytes);
        loadedPack.current = prefs.soundPack;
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

  useSpaceKey(ready, () => engine?.playPause());

  const recording = useMemo(() => (hasRecording ? (engine?.recording() ?? null) : null), [engine, hasRecording]);
  const waveUrl = activeFile?.url;
  const waveSize = activeFile?.size ?? 0;
  const waveTooLarge = Boolean(activeFile) && !canDecodeRecording(waveSize);
  const showWave = prefs.waveform && !syncing && !waveTooLarge;
  useEffect(() => {
    if (!recording || !showWave || wave) return;
    const abort = new AbortController();
    (async () => {
      const data = waveUrl ? (await fetchBytes(waveUrl, abort.signal)).buffer : recording.bytes();
      if (!data) return;
      const buffer = await decodeRecording(data);
      if (!abort.signal.aborted) setWave({ peaks: computePeaks(buffer, 900), duration: buffer.duration });
    })().catch((e) => {
      if (!abort.signal.aborted) console.error("[score]", e);
    });
    return () => abort.abort();
  }, [recording, showWave, wave, waveUrl]);
  const getWavePosition = useCallback(() => recording?.position() ?? 0, [recording]);
  const getWaveRange = useCallback(
    () => (loop && range && recording ? recording.timesOf(range) : null),
    [recording, loop, range]
  );

  function changePrefs(change: Partial<Prefs>) {
    const next = { ...prefs, ...change };
    setPrefs(next);
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify(next));
    } catch {
      // Nicht verfuegbar - die Auswahl gilt dann nur bis zum Verlassen der Seite.
    }
    if (change.soundPack) setSoundState("loading");
  }

  function changeMix(index: number, change: Partial<TrackMix>) {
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

  /** Wechselt die Aufnahme, null = die aus der Notendatei (oder keine). */
  function changeRecording(id: string | null, sync = false) {
    if (sync || syncing) {
      // Beim Synchronisieren stoeren Schleife und Vorzaehler.
      changeLoop(false);
      setRange(null);
      engine?.setRange(null);
      engine?.setCountIn(!sync && countIn);
    }
    setSyncError(null);
    setWave(null);
    // Dieselbe Aufnahme laeuft weiter, nur die Ansicht wechselt.
    const same = active && active.id === id;
    const next = id || info?.hasAudio ? "audio" : "synth";
    if (same && next === "audio" && source === "synth") changeSource("audio");
    else if (!same) setSource(next);
    setActive(id ? { id, take: same ? active.take : (active?.take ?? 0) + 1, syncing: sync } : null);
    if (sync) setPanelOpen(false);
  }

  function startSync(file: PracticeRecording) {
    if (file.otherScore && !confirm(t("sync.replaceConfirm", { filename: file.filename, score: file.otherScore }))) return;
    changeRecording(file.id, true);
  }

  /** Beendet das Synchronisieren; mit "saved" gelten ab jetzt diese Punkte. */
  function endSync(saved?: SyncPoints) {
    // Sonst oeffnet ein Neuladen der Seite wieder das Synchronisieren.
    if (openSync) window.history.replaceState(null, "", window.location.pathname);
    const points = saved ?? activeFile?.points;
    if (points) {
      engine?.updateSync(points);
      changeRecording(active!.id);
    } else {
      changeRecording(info?.hasAudio ? null : (recordings.find((r) => r.points)?.id ?? null));
    }
  }

  function removeSync(file: PracticeRecording) {
    if (!confirm(t("sync.removeConfirm", { filename: file.filename }))) return;
    startRemoving(async () => {
      const result = await deleteSyncAction(file.id);
      setSyncError(result?.error ?? null);
      if (result?.error) return;
      if (active?.id === file.id) changeRecording(null);
      router.refresh();
    });
  }

  function toggleMetronome() {
    setMetronome(!metronome);
    engine?.setMetronome(!metronome);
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
    const current = range ?? { from: 1, to: info?.barNumbers.length ?? 1 };
    const next =
      change.from !== undefined
        ? { from: change.from, to: Math.max(change.from, current.to) }
        : { from: Math.min(change.to!, current.from), to: change.to! };
    setRange(next);
    engine?.setRange(next);
  }

  function changeLoop(on: boolean) {
    setLoop(on);
    engine?.setLoop(on);
    staircase.restart();
  }

  /** Schleife ueber diese Takte einschalten. */
  function loopOver(next: ScoreBarRange) {
    setRange(next);
    engine?.setRange(next);
    changeLoop(true);
  }

  // Abschnitte aus Audiodateien haben keine Takte; zu lange gehoeren zu einer anderen Notendatei.
  const barSections = sections.flatMap((s) =>
    s.startBar !== null && s.endBar !== null && s.endBar <= (info?.barNumbers.length ?? 0)
      ? [{ ...s, startBar: s.startBar, endBar: s.endBar }]
      : []
  );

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

  const timeline = (
    <div className="flex items-center gap-3">
      <span className="w-10 shrink-0 text-right text-xs tabular-nums">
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
      <span className="w-10 shrink-0 text-xs tabular-nums">{formatTime(position.endMs)}</span>
    </div>
  );

  return (
    <PracticeShell
      song={song}
      fileId={fileId}
      headerExtra={
        info && (
          <Select
            aria-label={t("track")}
            value={track}
            onChange={(e) => {
              const index = Number(e.target.value);
              setTrack(index);
              engine?.showTrack(index);
            }}
            className="min-w-0 sm:max-w-64"
          >
            {info.tracks.map((item) => (
              <option key={item.index} value={item.index}>
                {trackName(item)}
              </option>
            ))}
          </Select>
        )
      }
    >
      <div className="flex min-h-0 flex-1 flex-col md:flex-row">
      {active && activeFile && (
        activeFile.video ? (
          <VideoFrame
            playing={playing}
            ready={ready}
            canEnlarge={!syncing}
            onPlayPause={() => engine?.playPause()}
            timeline={timeline}
            className={clsx("shrink-0 bg-black md:w-2/5 md:max-w-2xl", source === "synth" && "hidden")}
          >
            {(large) => (
              <video
                key={`${active.id}-${active.take}`}
                ref={setMedia}
                src={activeFile.url}
                preload="auto"
                playsInline
                aria-label={activeFile.filename}
                className={clsx(
                  "object-contain",
                  large ? "h-full w-full" : "mx-auto max-h-[30dvh] w-full md:h-full md:max-h-full"
                )}
              />
            )}
          </VideoFrame>
        ) : (
          <audio key={`${active.id}-${active.take}`} ref={setMedia} src={activeFile.url} preload="auto" className="hidden" />
        )
      )}
      <div
        ref={scrollRef}
        className={clsx(
          "score-paper relative isolate min-h-0 min-w-0 flex-1 overflow-auto",
          dark ? "bg-background text-white" : "light bg-white text-black"
        )}
      >
        {renderCount === 0 && !error && (
          <p role="status" className="p-6 text-center text-sm text-muted">
            {t("loading")}
          </p>
        )}
        {error && (
          <p role="alert" className="p-6 text-center text-sm font-medium text-danger">
            {t(error === "load" ? "loadError" : "unreadable")}
          </p>
        )}
        {info && prefs.layout === "page" && <ScoreHeader lines={info.header} zoom={prefs.zoom} />}
        <div className="relative">
          <div ref={scoreRef} />
          <div ref={setPins} />
        </div>
      </div>
      </div>

      {info && panelOpen && !syncing && (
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
                  {highSounds && <option value="high">{t("soundPacks.high")}</option>}
                </Select>
              </div>
            </div>

            {(info.hasAudio || recordings.length > 0) && (
              <>
                <RecordingList
                  embedded={info.hasAudio}
                  recordings={recordings}
                  active={active?.id ?? null}
                  disabled={!ready || removing}
                  onUse={(id) => changeRecording(id)}
                  onSync={startSync}
                  onRemove={removeSync}
                />
                {syncError && (
                  <p role="alert" className="text-xs text-danger">
                    {syncError}
                  </p>
                )}
              </>
            )}
            {hasRecording && (
              <label className="flex items-center gap-1.5 text-sm font-medium text-foreground">
                <input
                  type="checkbox"
                  disabled={waveTooLarge}
                  checked={prefs.waveform && !waveTooLarge}
                  onChange={(e) => changePrefs({ waveform: e.target.checked })}
                  className="h-3.5 w-3.5 rounded border-border accent-primary"
                />
                {t(waveTooLarge ? "sync.waveformTooLarge" : "showWaveform")}
              </label>
            )}
            {darkTheme && (
              <label className="flex items-center gap-1.5 text-sm font-medium text-foreground">
                <input
                  type="checkbox"
                  checked={prefs.lightPaper}
                  onChange={(e) => changePrefs({ lightPaper: e.target.checked })}
                  className="h-3.5 w-3.5 rounded border-border accent-primary"
                />
                {t("lightPaper")}
              </label>
            )}

            <SavedSections
              sections={barSections.map((s) => ({
                ...s,
                range: t("bars", {
                  from: info.barNumbers[s.startBar - 1],
                  to: info.barNumbers[s.endBar - 1],
                }),
              }))}
              onApply={(id) => {
                const section = barSections.find((s) => s.id === id);
                if (section) loopOver({ from: section.startBar, to: section.endBar });
              }}
              onSave={
                loop && range
                  ? (name) => saveSectionAction({ name, startBar: range.from, endBar: range.to })
                  : undefined
              }
              onDelete={deleteSectionAction}
            />
            <StaircaseSettings staircase={staircase} speed={speed} loopActive={loop} />

            {hasRecording && source !== "synth" && (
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
                  return (
                    <TrackMixRow
                      key={item.index}
                      name={trackName(item)}
                      detail={describe(item)}
                      mix={values}
                      maxVolume={1.5}
                      disabled={!synthAudible}
                      onChange={(change) => changeMix(item.index, change)}
                    />
                  );
                })}
              </ul>
            </div>
            <p className="text-xs text-muted">{t("help")}</p>
          </div>
        </section>
      )}

      {syncing && engine && info && media && active && activeFile && (
        <SyncEditor
          key={`${active.id}-${active.take}`}
          engine={engine}
          media={media}
          recording={activeFile}
          initial={activeFile.points}
          barNumbers={info.barNumbers}
          ready={ready}
          playing={playing}
          pins={pins}
          renderCount={renderCount}
          onSave={async (points, grid) => {
            const result = await saveSyncAction(active.id, { ...points, grid });
            if (result?.error) return result.error;
            endSync(points);
            router.refresh();
          }}
          onClose={() => endSync()}
          controls={
            <>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={!ready}
                aria-pressed={source === "both"}
                className={clsx("shrink-0", toggleClass(source === "both"))}
                onClick={() => changeSource(source === "both" ? "audio" : "both")}
              >
                {t("sync.withSounds")}
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={!ready}
                aria-pressed={metronome}
                className={clsx("shrink-0", toggleClass(metronome))}
                onClick={toggleMetronome}
              >
                <Timer className="h-4 w-4" />
                {tPractice("metronome")}
              </Button>
              <label className="flex shrink-0 items-center gap-2 text-xs text-muted">
                {tPractice("speed")}
                <Select value={speed} onChange={(e) => changeSpeed(Number(e.target.value))}>
                  {(SYNC_SPEEDS.includes(speed) ? SYNC_SPEEDS : [...SYNC_SPEEDS, speed].sort()).map((value) => (
                    <option key={value} value={value}>
                      {Math.round(value * 100)} %
                    </option>
                  ))}
                </Select>
              </label>
              {needsSynth && soundState !== "ready" && (
                <span
                  role={soundState === "error" ? "alert" : "status"}
                  className={clsx("shrink-0 text-xs", soundState === "error" ? "text-danger" : "text-muted")}
                >
                  {t(soundState === "error" ? "soundError" : "soundLoading")}
                </span>
              )}
            </>
          }
        />
      )}

      {info && !syncing && (
        <ControlBar
          timeline={
            <>
              {showWave && recording && wave && (
                <Waveform
                  peaks={wave.peaks}
                  duration={wave.duration}
                  getPosition={getWavePosition}
                  getRange={getWaveRange}
                  onSeek={(time) => ready && recording.seek(time)}
                  onSelect={(start, end) =>
                    ready && loopOver({ from: recording.barAt(start), to: recording.barAt(end) })
                  }
                  label={tPractice("waveform")}
                  className="mb-1.5 h-14"
                />
              )}
              <div className="text-muted">{timeline}</div>
            </>
          }
          ready={ready}
          playing={playing}
          onPlayPause={() => engine?.playPause()}
          onToStart={() => engine?.toStart()}
          onStop={() => engine?.stop()}
          metronome={{
            on: metronome,
            onToggle: toggleMetronome,
          }}
          countIn={{
            on: countIn,
            onToggle: () => {
              setCountIn(!countIn);
              engine?.setCountIn(!countIn);
            },
          }}
          loop={{ on: loop, onToggle: () => changeLoop(!loop) }}
          buttons={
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
          }
          source={
            hasRecording && (
              <SegmentedSwitch
                label={t("source")}
                options={SOURCES.map((s) => ({ value: s, label: t(`sources.${s}`) }))}
                value={source}
                onChange={changeSource}
              />
            )
          }
          speed={speed}
          onSpeed={changeSpeed}
          pitch={pitch}
          onPitch={changePitch}
          pitchAvailable={pitchAvailable}
          pitchFailed={pitchFailed}
          songKey={song.songKey}
          playedKey={song.playedKey}
        >
          {loop && (
            <div className="mt-1.5 flex flex-wrap items-center justify-center gap-2 text-sm text-muted">
              {(["from", "to"] as const).map((edge) => (
                <label key={edge} className="flex items-center gap-2">
                  <span className="whitespace-nowrap">{t(edge === "from" ? "loopFrom" : "loopTo")}</span>
                  <Select
                    value={range?.[edge] ?? (edge === "from" ? 1 : info.barNumbers.length)}
                    disabled={!ready}
                    onChange={(e) => changeRange({ [edge]: Number(e.target.value) })}
                  >
                    {info.barNumbers.map((number, i) => (
                      <option key={i} value={i + 1}>
                        {number}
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
        </ControlBar>
      )}
    </PracticeShell>
  );
}
