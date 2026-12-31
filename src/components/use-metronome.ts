"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { isValidBpm, type Meter } from "@/lib/metronome";
import {
  CLICK_SOUNDS,
  DRUM_MODES,
  MetronomeEngine,
  type ClickSound,
  type DrumMode,
  type MetronomeConfig,
  type ScorePlayback,
  type VisibleBeat,
} from "@/lib/metronome-engine";
import type { AnnouncementClips } from "@/lib/score/announcement-cues";
import { VOICE_LANGUAGES, voicesOf, type VoiceId, type VoiceLanguage } from "@/lib/speech/voices";
import { announceMetronomeStart, onPlayerStart } from "@/lib/audio-focus";

// --- Geraete-Einstellungen (localStorage) -----------------------------------
// Klang, Lautstaerke, Anzeige und Pedal haengen von Handy, Kopfhoerer und
// Person ab und gehoeren deshalb nicht in die geteilten Songdaten.

export const PEDAL_MODES = ["prevNext", "nextToggle"] as const;
export type PedalMode = (typeof PEDAL_MODES)[number];
/** Notenband auf der Buehne: aus oder Darstellung der eigenen Spur. */
export const STRIP_VIEWS = ["off", "tabs", "notes", "both"] as const;
export type StripView = (typeof STRIP_VIEWS)[number];
export const STRIP_ZOOMS = [0.8, 1, 1.3, 1.6, 2] as const;
/** Liedtext auf der Buehne: Zeilen vor und nach der aktuellen, 0 = aus. */
export const LYRICS_BACK = [0, 1, 2] as const;
export const LYRICS_AHEAD = [0, 1, 2, 3] as const;
/** Aktuelle Zeile allein, mit Strich unter dem gesungenen Teil oder mit farbigen Silben. */
export const LYRICS_HIGHLIGHTS = ["line", "progress", "syllable"] as const;
export type LyricsHighlight = (typeof LYRICS_HIGHLIGHTS)[number];
export const COUNT_IN_BARS = [0, 1, 2] as const;
export type CountInBars = (typeof COUNT_IN_BARS)[number];
export const MIN_DISPLAY_OFFSET_MS = -100;
export const MAX_DISPLAY_OFFSET_MS = 500;

export type MetronomePrefs = {
  sound: ClickSound;
  accentVolume: number;
  normalVolume: number;
  subVolume: number;
  /** Vorzaehler in Takten, 0 = aus. */
  countIn: CountInBars;
  /** Schlagzeug aus der Notendatei statt des Klicks oder dazu. */
  drumMode: DrumMode;
  drumVolume: number;
  /** Anzeige gegenueber dem Ton verzoegern (positiv), z. B. bei Bluetooth. */
  displayOffsetMs: number;
  /** Nur Buehnenseite: */
  flash: boolean;
  light: boolean;
  pedalMode: PedalMode;
  stripView: StripView;
  stripZoom: number;
  /** Takte im Notenband nach ihrer Dauer gleich breit statt nach Notendichte. */
  stripEvenBars: boolean;
  /** Liedtext aus der Notendatei. */
  lyrics: boolean;
  lyricsBack: number;
  lyricsAhead: number;
  lyricsZoom: number;
  lyricsHighlight: LyricsHighlight;
  /** Sprache, in der der naechste Songteil angesagt wird. */
  announce: VoiceLanguage | "off";
  /** Gewaehlte Stimme je Sprache. */
  announceVoices: Record<VoiceLanguage, VoiceId>;
  announceVolume: number;
};

const PREFS_KEY = "bandplaner:metronome";
const PREFS_EVENT = "bandplaner:metronome-prefs";
const DEFAULT_PREFS: MetronomePrefs = {
  sound: "click",
  accentVolume: 1,
  normalVolume: 0.6,
  subVolume: 0.3,
  countIn: 0,
  drumMode: "click",
  drumVolume: 0.8,
  displayOffsetMs: 0,
  flash: false,
  light: false,
  pedalMode: "prevNext",
  stripView: "off",
  stripZoom: 1.3,
  stripEvenBars: false,
  lyrics: false,
  lyricsBack: 1,
  lyricsAhead: 2,
  lyricsZoom: 1,
  lyricsHighlight: "progress",
  announce: "off",
  announceVoices: { de: "thorsten", en: "ljspeech" },
  announceVolume: 0.8,
};
// Haelt die Wahl fuer die laufende Sitzung, falls localStorage gesperrt ist.
let memoryPrefs: string | null = null;

function parsePrefs(raw: string | null): MetronomePrefs {
  let data: Partial<Record<keyof MetronomePrefs, unknown>> = {};
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    if (typeof parsed === "object" && parsed !== null) data = parsed;
  } catch {
    // Beschaedigter Eintrag - Standard verwenden.
  }
  const within = (value: unknown, min: number, max: number, fallback: number) =>
    typeof value === "number" && value >= min && value <= max ? value : fallback;
  const voices = data.announceVoices as Partial<Record<VoiceLanguage, unknown>> | null | undefined;
  return {
    sound: CLICK_SOUNDS.find((s) => s === data.sound) ?? DEFAULT_PREFS.sound,
    accentVolume: within(data.accentVolume, 0, 1, DEFAULT_PREFS.accentVolume),
    normalVolume: within(data.normalVolume, 0, 1, DEFAULT_PREFS.normalVolume),
    subVolume: within(data.subVolume, 0, 1, DEFAULT_PREFS.subVolume),
    // Frueher nur an oder aus.
    countIn: data.countIn === true ? 1 : (COUNT_IN_BARS.find((n) => n === data.countIn) ?? DEFAULT_PREFS.countIn),
    drumMode: DRUM_MODES.find((m) => m === data.drumMode) ?? DEFAULT_PREFS.drumMode,
    drumVolume: within(data.drumVolume, 0, 1, DEFAULT_PREFS.drumVolume),
    displayOffsetMs: within(data.displayOffsetMs, MIN_DISPLAY_OFFSET_MS, MAX_DISPLAY_OFFSET_MS, 0),
    flash: data.flash === true,
    light: data.light === true,
    pedalMode: PEDAL_MODES.find((m) => m === data.pedalMode) ?? DEFAULT_PREFS.pedalMode,
    stripView: STRIP_VIEWS.find((v) => v === data.stripView) ?? DEFAULT_PREFS.stripView,
    stripZoom: STRIP_ZOOMS.find((z) => z === data.stripZoom) ?? DEFAULT_PREFS.stripZoom,
    stripEvenBars: data.stripEvenBars === true,
    lyrics: data.lyrics === true,
    lyricsBack: LYRICS_BACK.find((n) => n === data.lyricsBack) ?? DEFAULT_PREFS.lyricsBack,
    lyricsAhead: LYRICS_AHEAD.find((n) => n === data.lyricsAhead) ?? DEFAULT_PREFS.lyricsAhead,
    lyricsZoom: STRIP_ZOOMS.find((z) => z === data.lyricsZoom) ?? DEFAULT_PREFS.lyricsZoom,
    lyricsHighlight: LYRICS_HIGHLIGHTS.find((h) => h === data.lyricsHighlight) ?? DEFAULT_PREFS.lyricsHighlight,
    announce: VOICE_LANGUAGES.find((l) => l === data.announce) ?? "off",
    announceVoices: {
      de: voicesOf("de").find((id) => id === voices?.de) ?? DEFAULT_PREFS.announceVoices.de,
      en: voicesOf("en").find((id) => id === voices?.en) ?? DEFAULT_PREFS.announceVoices.en,
    },
    announceVolume: within(data.announceVolume, 0, 1, DEFAULT_PREFS.announceVolume),
  };
}

function readPrefs() {
  try {
    return localStorage.getItem(PREFS_KEY) ?? memoryPrefs;
  } catch {
    return memoryPrefs;
  }
}

function subscribePrefs(callback: () => void) {
  window.addEventListener(PREFS_EVENT, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(PREFS_EVENT, callback);
    window.removeEventListener("storage", callback);
  };
}

export type UpdateMetronomePrefs = (patch: Partial<MetronomePrefs>) => void;

export function useMetronomePrefs(): readonly [MetronomePrefs, UpdateMetronomePrefs] {
  const raw = useSyncExternalStore(subscribePrefs, readPrefs, () => null);
  const prefs = useMemo(() => parsePrefs(raw), [raw]);
  const update = (patch: Partial<MetronomePrefs>) => {
    memoryPrefs = JSON.stringify({ ...prefs, ...patch });
    try {
      localStorage.setItem(PREFS_KEY, memoryPrefs);
    } catch {
      // Gilt dann nur bis zum Neuladen.
    }
    window.dispatchEvent(new Event(PREFS_EVENT));
  };
  return [prefs, update];
}

// --- Steuerung ---------------------------------------------------------------

/**
 * Verbindet MetronomeEngine mit React: gemeinsame Grundlage der Karte am Song
 * und der Buehnenseite. Aenderungen an Tempo, Muster und Klang wirken sofort,
 * auch waehrend das Metronom laeuft.
 */
export function useMetronome({
  bpm,
  meter,
  countInBeats,
  prefs,
  score = null,
  announcements = null,
}: {
  bpm: number | null;
  meter: Meter;
  /** Song.countInBeats: Zaehlzeiten statt des einen Takts; null/0 = ein Takt. */
  countInBeats: number | null;
  prefs: MetronomePrefs;
  /** Ablauf aus der Notendatei; ohne sie laeuft der Klick endlos in der Taktart des Songs. */
  score?: Pick<ScorePlayback, "timeline" | "kit" | "beatQuarters"> | null;
  /** Gesprochene Songteile (nur Buehne). */
  announcements?: AnnouncementClips | null;
}) {
  const [running, setRunning] = useState(false);
  const [visible, setVisible] = useState<VisibleBeat | null>(null);
  const [failed, setFailed] = useState(false);
  const engineRef = useRef<MetronomeEngine | null>(null);

  const config = useMemo<MetronomeConfig | null>(
    () =>
      isValidBpm(bpm)
        ? {
            bpm,
            pattern: meter.pattern,
            subdivision: meter.subdivision,
            sound: prefs.sound,
            accentVolume: prefs.accentVolume,
            normalVolume: prefs.normalVolume,
            subVolume: prefs.subVolume,
            beatUnit: meter.beatUnit,
            score: score && {
              ...score,
              mode: prefs.drumMode,
              drumVolume: prefs.drumVolume,
              announcements,
              announcementVolume: prefs.announceVolume,
            },
          }
        : null,
    [bpm, meter, prefs, score, announcements]
  );

  useEffect(() => {
    if (config) engineRef.current?.setConfig(config);
  }, [config]);

  useEffect(() => () => engineRef.current?.dispose(), []);

  function stop() {
    engineRef.current?.stop();
    setRunning(false);
    setVisible(null);
  }

  /** Startet (neu) auf der Eins; aus einer Nutzeraktion heraus aufzurufen. */
  function start({ countIn = prefs.countIn }: { countIn?: CountInBars } = {}) {
    if (!config) return;
    announceMetronomeStart();
    const engine = (engineRef.current ??= new MetronomeEngine(config));
    engine.setConfig(config);
    setFailed(false);
    setVisible(null);
    setRunning(true);
    engine.start(countIn ? { beats: countInBeats, bars: countIn } : null).catch(() => {
      setRunning(false);
      setFailed(true);
    });
  }

  // Player gestartet -> Metronom anhalten.
  useEffect(() => {
    if (!running) return;
    return onPlayerStart(() => {
      engineRef.current?.stop();
      setRunning(false);
      setVisible(null);
    });
  }, [running]);

  const { displayOffsetMs } = prefs;
  useEffect(() => {
    if (!running) return;
    let frame = 0;
    const draw = () => {
      if (engineRef.current?.finished(displayOffsetMs / 1000)) {
        stop();
        return;
      }
      const beat = engineRef.current?.currentBeat(displayOffsetMs / 1000) ?? null;
      setVisible((prev) => (prev?.id === beat?.id ? prev : beat));
      frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [running, displayOffsetMs]);

  /** Stelle im Song passend zur Anzeige; zum Lesen im Animationstakt. */
  const songPosition = useCallback(
    () => engineRef.current?.songPosition(displayOffsetMs / 1000) ?? null,
    [displayOffsetMs]
  );

  return { ready: config !== null, running, visible, failed, start, stop, songPosition };
}
