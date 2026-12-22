"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { isValidBpm, type Meter } from "@/lib/metronome";
import {
  CLICK_SOUNDS,
  MetronomeEngine,
  type ClickSound,
  type MetronomeConfig,
  type VisibleBeat,
} from "@/lib/metronome-engine";
import { announceMetronomeStart, onPlayerStart } from "@/lib/audio-focus";

// --- Geraete-Einstellungen (localStorage) -----------------------------------
// Klang, Lautstaerke, Anzeige und Pedal haengen von Handy, Kopfhoerer und
// Person ab und gehoeren deshalb nicht in die geteilten Songdaten.

export const PEDAL_MODES = ["prevNext", "nextToggle"] as const;
export type PedalMode = (typeof PEDAL_MODES)[number];
export const MIN_DISPLAY_OFFSET_MS = -100;
export const MAX_DISPLAY_OFFSET_MS = 500;

export type MetronomePrefs = {
  sound: ClickSound;
  accentVolume: number;
  normalVolume: number;
  subVolume: number;
  countIn: boolean;
  /** Anzeige gegenueber dem Ton verzoegern (positiv), z. B. bei Bluetooth. */
  displayOffsetMs: number;
  /** Nur Buehnenseite: */
  flash: boolean;
  light: boolean;
  pedalMode: PedalMode;
};

const PREFS_KEY = "bandplaner:metronome";
const PREFS_EVENT = "bandplaner:metronome-prefs";
const DEFAULT_PREFS: MetronomePrefs = {
  sound: "click",
  accentVolume: 1,
  normalVolume: 0.6,
  subVolume: 0.3,
  countIn: false,
  displayOffsetMs: 0,
  flash: false,
  light: false,
  pedalMode: "prevNext",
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
  return {
    sound: CLICK_SOUNDS.find((s) => s === data.sound) ?? DEFAULT_PREFS.sound,
    accentVolume: within(data.accentVolume, 0, 1, DEFAULT_PREFS.accentVolume),
    normalVolume: within(data.normalVolume, 0, 1, DEFAULT_PREFS.normalVolume),
    subVolume: within(data.subVolume, 0, 1, DEFAULT_PREFS.subVolume),
    countIn: data.countIn === true,
    displayOffsetMs: within(data.displayOffsetMs, MIN_DISPLAY_OFFSET_MS, MAX_DISPLAY_OFFSET_MS, 0),
    flash: data.flash === true,
    light: data.light === true,
    pedalMode: PEDAL_MODES.find((m) => m === data.pedalMode) ?? DEFAULT_PREFS.pedalMode,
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
}: {
  bpm: number | null;
  meter: Meter;
  /** Song.countInBeats; null/0 = ein Takt. */
  countInBeats: number | null;
  prefs: MetronomePrefs;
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
          }
        : null,
    [bpm, meter, prefs]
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
  function start({ countIn = prefs.countIn }: { countIn?: boolean } = {}) {
    if (!config) return;
    announceMetronomeStart();
    const engine = (engineRef.current ??= new MetronomeEngine(config));
    engine.setConfig(config);
    setFailed(false);
    setVisible(null);
    setRunning(true);
    const beats = countInBeats && countInBeats > 0 ? countInBeats : meter.beats;
    engine.start(countIn ? beats : 0).catch(() => {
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
      const beat = engineRef.current?.currentBeat(displayOffsetMs / 1000) ?? null;
      setVisible((prev) => (prev?.id === beat?.id ? prev : beat));
      frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [running, displayOffsetMs]);

  return { ready: config !== null, running, visible, failed, start, stop };
}
