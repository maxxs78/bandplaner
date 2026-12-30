"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Minus, Plus, RotateCcw, Wand2 } from "lucide-react";
import type { SoundTouchNode } from "@soundtouchjs/audio-worklet";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import {
  ControlBar,
  MAX_SEMITONES,
  SavedSections,
  SegmentedSwitch,
  StaircaseSettings,
  TrackMixRow,
  useSpaceKey,
  useStaircase,
  type ActionResult,
} from "@/components/practice/practice-controls";
import { PracticeShell, type PracticeSong } from "@/components/practice/practice-shell";
import { StemDownload } from "@/components/practice/stem-download";
import { Waveform } from "@/components/practice/waveform";
import { playClick as scheduleClick } from "@/lib/click";
import {
  audibleLevels,
  measureMp3Lead,
  mixTracks,
  stemVariantFor,
  toAudioBuffer,
  type TrackMix,
} from "@/lib/stem-audio";
import { stemLabels } from "@/lib/stem-labels";
import type { OwnStemLevel } from "@/lib/stem-roles";
import { computePeaks } from "@/lib/waveform";
import { keysMatch, keySemitoneDiff } from "@/lib/music-key";
import { resolveMeter } from "@/lib/metronome";
import { announcePlayerStart, onMetronomeStart } from "@/lib/audio-focus";
import { detectKey, type DetectedKey } from "@/lib/key-detection";
import { updateSongKeyAction, updateSongBpmAction } from "@/app/(app)/bands/[bandId]/songs/actions";

const WORKLET_URL = "/audio-worklet/soundtouch-processor.js";
// Deckt vom langsamen Ballad-Tempo bis zu schnellem Punk/Metal praktisch alles ab,
// was bei einer Bandprobe realistisch vorkommt.
const BPM_DETECTION_RANGE = { minTempo: 60, maxTempo: 200 };

function formatTime(seconds: number) {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

function formatTimeMs(seconds: number) {
  const clamped = Number.isFinite(seconds) && seconds > 0 ? seconds : 0;
  const m = Math.floor(clamped / 60);
  const s = Math.floor(clamped % 60);
  const ms = Math.floor((clamped - Math.floor(clamped)) * 1000);
  return `${m}:${s.toString().padStart(2, "0")}.${ms.toString().padStart(3, "0")}`;
}

/** Wiederholt den Bereich in allen Quellen gleich, oder schaltet die Schleife ab. */
function setNativeLoop(sources: AudioBufferSourceNode[], loop: { start: number; end: number } | null, lead: number) {
  for (const source of sources) {
    if (loop) {
      source.loopStart = loop.start + lead;
      source.loopEnd = loop.end + lead;
    }
    source.loop = loop !== null;
  }
}

type Section = {
  id: string;
  name: string;
  startSec: number | null;
  endSec: number | null;
  canDelete: boolean;
};

/** Getrennte Spuren der Datei samt den persoenlichen Vorgaben. */
export type PracticeStems = {
  setId: string;
  durationSec: number;
  tracks: { id: string; role: string; name: string | null }[];
  /** Instrumente, die die Person laut Besetzungsrollen selbst spielt. */
  ownRoles: string[];
  ownLevel: OwnStemLevel;
  canDownload: boolean;
};

/** Einspur = die Audiodatei selbst, Mehrspur = ihre getrennten Spuren. */
type Mode = "single" | "multi";

/** Fertig entpackter Ton: alle Puffer laufen gleichzeitig und sind gleich lang. */
type LoadedAudio = {
  buffers: AudioBuffer[];
  /** Stille am Anfang der Puffer (MP3 der Spuren), in Sekunden. */
  lead: number;
  duration: number;
  peaks: Float32Array;
  mono: boolean;
};

const OWN_STEM_VOLUME = 0.3;
const NO_MIX: TrackMix[] = [{ volume: 1, mute: false, solo: false }];

function initialMix(stems: PracticeStems | undefined): TrackMix[] {
  return (stems?.tracks ?? []).map((track) => {
    const own = stems!.ownRoles.includes(track.role);
    return {
      volume: own && stems!.ownLevel === "QUIETER" ? OWN_STEM_VOLUME : 1,
      mute: own && stems!.ownLevel === "MUTED",
      solo: false,
    };
  });
}

/**
 * Merkt sich waehrend des Ladens, dass es laeuft: Beendet das Geraet die Seite
 * dabei aus Speichermangel, wird beim naechsten Oeffnen nicht dasselbe versucht.
 */
const stemLoadMark = {
  key: (setId: string) => `bandplaner:stemLoad:${setId}`,
  isSet(setId: string) {
    try {
      return sessionStorage.getItem(this.key(setId)) !== null;
    } catch {
      return false;
    }
  },
  set(setId: string, on: boolean) {
    try {
      if (on) sessionStorage.setItem(this.key(setId), "1");
      else sessionStorage.removeItem(this.key(setId));
    } catch {
      // Ohne Speicher entfaellt nur diese Vorsicht.
    }
  },
};

async function fetchAudio(url: string, init?: RequestInit) {
  const response = await fetch(url, init);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.arrayBuffer();
}

/** Alle Spuren als ein Mono-Signal: fuer Wellenform sowie Tempo- und Tonarterkennung. */
function monoSum(context: BaseAudioContext, { buffers, lead, duration }: Omit<LoadedAudio, "peaks" | "mono">) {
  const levels = buffers.map(() => 1);
  return toAudioBuffer(context, mixTracks(buffers, levels, { lead, durationSec: duration, mono: true }));
}

/** Uebungsmodus fuer Audiodateien. */
export function AudioPractice({
  song,
  fileId,
  fileUrl: src,
  songBpm,
  keyDetectionEnabled,
  timeSignature,
  countInBeats,
  clickOffsetMs,
  clickPattern,
  clickBeatUnit,
  canManageSong = false,
  sections,
  saveSectionAction,
  deleteSectionAction,
  saveClickSettingsAction,
  stems,
}: {
  song: PracticeSong;
  fileId: string;
  fileUrl: string;
  /** Bandweit hinterlegtes Grundtempo des Songs. */
  songBpm?: number | null;
  keyDetectionEnabled?: boolean;
  timeSignature?: string | null;
  /** Song.countInBeats - Vorzähler-Schläge (null/0 = Grundwert aus Taktart). */
  countInBeats?: number | null;
  /** Song.clickOffsetMs - Feinversatz der Klick-Spur zum Downbeat. */
  clickOffsetMs?: number | null;
  /** Song.clickPattern / Song.clickBeatUnit - Betonung und Zählweise (siehe src/lib/metronome.ts). */
  clickPattern?: string | null;
  clickBeatUnit?: string | null;
  /** Darf der Nutzer die Klick-Einstellungen dauerhaft am Song speichern? */
  canManageSong?: boolean;
  /** Bandweit gespeicherte Übungsabschnitte. */
  sections: Section[];
  saveSectionAction: (input: { name: string; startSec: number; endSec: number }) => Promise<ActionResult>;
  deleteSectionAction: (id: string) => Promise<ActionResult>;
  saveClickSettingsAction?: (settings: {
    countInBeats?: number | null;
    clickOffsetMs?: number | null;
  }) => Promise<{ error?: string } | undefined>;
  /** Fehlt, wenn die Datei keine getrennten Spuren hat oder Mehrspur aus ist. */
  stems?: PracticeStems;
}) {
  const { bandId, songId, songKey, playedKey } = song;
  const router = useRouter();
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [errorText, setErrorText] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const [position, setPosition] = useState(0);
  const [duration, setDuration] = useState(0);
  const [tempo, setTempo] = useState(1);
  const [semitones, setSemitones] = useState(0);
  const [loopStart, setLoopStart] = useState<number | null>(null);
  const [loopEnd, setLoopEnd] = useState<number | null>(null);
  // Erkanntes Grundtempo (bei 100% Wiedergabegeschwindigkeit), unabhaengig vom
  // Tempo-Regler ermittelt - null, solange die Analyse noch laeuft oder
  // fehlgeschlagen ist.
  const [baseBpm, setBaseBpm] = useState<number | null>(null);
  const [keyDetection, setKeyDetection] = useState<
    | { status: "idle" }
    | { status: "detecting" }
    | { status: "done"; result: DetectedKey }
    | { status: "error" }
  >({ status: "idle" });
  const [keyAdopted, setKeyAdopted] = useState(false);
  const [keyBannerDismissed, setKeyBannerDismissed] = useState(false);
  const [bpmAdopted, setBpmAdopted] = useState(false);
  const [bpmBannerDismissed, setBpmBannerDismissed] = useState(false);
  const [adoptPending, startAdopt] = useTransition();
  const [adoptBpmPending, startAdoptBpm] = useTransition();
  const t = useTranslations("practicePlayer");
  const tPractice = useTranslations("practice");
  const tStems = useTranslations("stems");

  // Unterteilungen bleiben hier bewusst aussen vor: zur Aufnahme zählen nur die
  // Zählzeiten. Das Tempo kommt weiterhin zuerst aus der Aufnahme (clickBpm).
  const { beats: beatsPerBar, pattern: beatPattern } = useMemo(
    () => resolveMeter({ timeSignature, clickPattern, clickBeatUnit }),
    [timeSignature, clickPattern, clickBeatUnit]
  );

  // --- Klick-Spur / Einzähler / Tempo-Treppe / gespeicherte Loops ------------
  const [clickEnabled, setClickEnabled] = useState(false);
  const [countInEnabled, setCountInEnabled] = useState(false);
  const [countingIn, setCountingIn] = useState(false);
  // Erkannte Downbeat-Phase aus der Beat-Analyse (Sekunden) - Vorbelegung fuer
  // den Klick-Versatz, solange am Song nichts Eigenes hinterlegt ist.
  const [detectedOffsetSec, setDetectedOffsetSec] = useState<number | null>(null);
  const [localOffsetMs, setLocalOffsetMs] = useState<number | null>(
    clickOffsetMs ?? null
  );
  const [localCountIn, setLocalCountIn] = useState<number>(
    countInBeats && countInBeats > 0 ? countInBeats : beatsPerBar
  );
  const staircase = useStaircase();
  const [savePending, startSave] = useTransition();
  const [clickSettingsSaved, setClickSettingsSaved] = useState(false);

  const countInTimerRef = useRef<number | null>(null);
  const playingRef = useRef(false);
  const countingInRef = useRef(false);
  const manualLoopRef = useRef(false);
  // Verhindert Doppel-Auslösung des Loop-Nachtriggers, bis der nächste
  // Durchlauf (ggf. nach Einzähler) tatsächlich gestartet ist.
  const repeatingRef = useRef(false);

  // Grundtempo für das Klick-Raster: erkanntes Tempo bevorzugt (passt zur
  // erkannten Phase), sonst das bandweit hinterlegte.
  const clickBpm = baseBpm ?? songBpm ?? null;
  const storedOffsetMs = localOffsetMs ?? clickOffsetMs ?? null;
  const clickOffsetSec =
    storedOffsetMs != null ? storedOffsetMs / 1000 : detectedOffsetSec ?? 0;
  const effectiveCountIn = Math.max(0, Math.round(localCountIn || 0));
  const loopIsSet = loopStart !== null && loopEnd !== null && loopEnd > loopStart;
  const manualLoop = loopIsSet && (staircase.enabled || countInEnabled);

  const contextRef = useRef<AudioContext | null>(null);
  const audioRef = useRef<LoadedAudio | null>(null);
  const soundTouchRef = useRef<SoundTouchNode | null>(null);
  // Je Puffer eine Quelle und ein Lautstaerkeregler; alle Regler speisen denselben
  // SoundTouch-Baustein, deshalb laufen die Spuren nie auseinander.
  const sourcesRef = useRef<AudioBufferSourceNode[]>([]);
  const gainsRef = useRef<GainNode[]>([]);

  // Mit Spuren beginnt der Uebungsmodus immer mehrspurig.
  const [mode, setMode] = useState<Mode>(stems ? "multi" : "single");
  const [mix, setMix] = useState<TrackMix[]>(() => initialMix(stems));
  const mixRef = useRef(mix);
  const [stemNotice, setStemNotice] = useState<"memory" | "failed" | null>(null);
  const [loadedTracks, setLoadedTracks] = useState(0);
  const [stemSource, setStemSource] = useState<LoadedAudio | null>(null);
  const loadedRef = useRef<Partial<Record<Mode, LoadedAudio>>>({});
  /** Von Hand auf Mehrspur gestellt: trotz knappem Speicher versuchen. */
  const forceStemsRef = useRef(false);
  const resumeRef = useRef(false);
  const bpmDoneRef = useRef(false);
  const [peaks, setPeaks] = useState<Float32Array | null>(null);
  // Bezugspunkte fuer die Positionsberechnung - AudioBufferSourceNode hat selbst
  // keine currentTime, die Position wird aus der verstrichenen Kontextzeit
  // hochgerechnet und bei jeder Aenderung neu geeicht.
  const anchorRef = useRef({ contextTime: 0, offset: 0 });
  const tempoRef = useRef(1);
  const loopRef = useRef<{ start: number; end: number } | null>(null);

  // Aufraeumen beim Verlassen des Uebungsmodus.
  useEffect(() => {
    return () => {
      if (countInTimerRef.current) window.clearTimeout(countInTimerRef.current);
      for (const source of sourcesRef.current) {
        source.onended = null;
        source.disconnect();
      }
      sourcesRef.current = [];
      soundTouchRef.current?.disconnect();
      soundTouchRef.current = null;
      void contextRef.current?.close();
      contextRef.current = null;
      loadedRef.current = {};
    };
  }, []);

  useEffect(() => {
    playingRef.current = playing;
  }, [playing]);
  useEffect(() => {
    countingInRef.current = countingIn;
  }, [countingIn]);
  useEffect(() => {
    manualLoopRef.current = manualLoop;
  }, [manualLoop]);

  const currentPosition = useCallback(() => {
    const context = contextRef.current;
    if (!context || !playing || countingIn) return anchorRef.current.offset;
    // Der Start liegt einen Moment in der Zukunft (siehe startAt).
    const elapsed = Math.max(0, context.currentTime - anchorRef.current.contextTime) * tempoRef.current;
    let next = anchorRef.current.offset + elapsed;

    const loop = loopRef.current;
    if (loop && next > loop.end) {
      const span = loop.end - loop.start;
      next = span > 0 ? loop.start + ((next - loop.start) % span) : loop.start;
    }
    return Math.min(next, audioRef.current?.duration ?? 0);
  }, [playing, countingIn]);

  const stopSource = useCallback(() => {
    for (const source of sourcesRef.current) {
      source.onended = null;
      try {
        source.stop();
      } catch {
        // bereits beendet
      }
      source.disconnect();
    }
    sourcesRef.current = [];
  }, []);

  const startAt = useCallback(
    (offset: number) => {
      const context = contextRef.current;
      const audio = audioRef.current;
      if (!context || !audio) return;

      stopSource();
      const { buffers, lead } = audio;
      const clamped = Math.max(0, Math.min(offset, audio.duration - 0.01));
      // Gemeinsamer Startzeitpunkt knapp in der Zukunft: Mit "sofort" koennten
      // einzelne Spuren einen Verarbeitungsblock spaeter beginnen.
      const when = context.currentTime + (buffers.length > 1 ? 0.03 : 0);
      const sources = buffers.map((buffer, i) => {
        const source = context.createBufferSource();
        source.buffer = buffer;
        source.playbackRate.value = tempoRef.current;
        source.connect(gainsRef.current[i]);
        return source;
      });
      // Bei aktiver Tempo-Treppe / Einzähler-pro-Durchlauf wird die Schleife
      // manuell nachgetriggert (siehe Loop-Supervisor), sonst nativ und
      // sample-genau lückenlos.
      setNativeLoop(sources, manualLoopRef.current ? null : loopRef.current, lead);
      sources[0].onended = () => {
        if (sourcesRef.current === sources && !loopRef.current) {
          setPlaying(false);
          anchorRef.current = { contextTime: context.currentTime, offset: 0 };
          setPosition(0);
        }
      };
      for (const source of sources) source.start(when, clamped + lead);
      sourcesRef.current = sources;
      anchorRef.current = { contextTime: when, offset: clamped };
      setPosition(clamped);
    },
    [stopSource]
  );

  /** Schliesst fertig geladenen Ton an den SoundTouch-Baustein an. */
  const activate = useCallback((audio: LoadedAudio, forMode: Mode) => {
    const context = contextRef.current;
    const node = soundTouchRef.current;
    if (!context || !node) return;
    gainsRef.current.forEach((gain) => gain.disconnect());
    const levels = audibleLevels(forMode === "multi" ? mixRef.current : NO_MIX);
    gainsRef.current = audio.buffers.map((_, i) => {
      const gain = context.createGain();
      gain.gain.value = levels[i];
      gain.connect(node);
      return gain;
    });
    audioRef.current = audio;
    setPeaks(audio.peaks);
    setDuration(audio.duration);
    setStemSource(forMode === "multi" ? audio : null);
  }, []);

  // Datei bzw. Spuren laden, dekodieren und den Worklet-Graphen aufbauen.
  useEffect(() => {
    if (loadedRef.current[mode]) return;
    let cancelled = false;
    const setId = mode === "multi" ? stems?.setId : undefined;

    async function loadFile(context: AudioContext): Promise<LoadedAudio> {
      // cache: "no-store": Die Datei wurde meist schon vom normalen Audioplayer
      // per Range-Request (206) angespielt und liegt als Teil-Eintrag im
      // Browser-Cache. Chrome scheitert dann beim vollstaendigen Abruf
      // gelegentlich mit ERR_CACHE_WRITE_FAILURE, was fetch() als
      // "Failed to fetch" meldet. Am Cache vorbei geladen tritt das nicht auf.
      const buffer = await context.decodeAudioData(await fetchAudio(src, { cache: "no-store" }));
      return { buffers: [buffer], lead: 0, duration: buffer.duration, peaks: computePeaks(buffer, 900), mono: false };
    }

    /** null = passt nicht in den Arbeitsspeicher des Geraets. */
    async function loadStems(context: AudioContext, { tracks, durationSec }: PracticeStems) {
      let variant = stemVariantFor(tracks.length, durationSec, context.sampleRate);
      if (forceStemsRef.current) variant ??= "mono";
      else if (stemLoadMark.isSet(setId!)) return null;
      if (!variant) return null;

      stemLoadMark.set(setId!, true);
      const lead = await measureMp3Lead(context);
      // Alles gleichzeitig laden, aber nacheinander entpacken: Das haelt den Speicherbedarf klein.
      const files = tracks.map((track) => fetchAudio(`/api/stems/${track.id}?variant=${variant}`));
      files.forEach((file) => file.catch(() => {})); // Gemeldet wird der Fehler unten beim Warten.
      const buffers: AudioBuffer[] = [];
      for (const file of files) {
        const data = await file;
        if (cancelled) return null;
        buffers.push(await context.decodeAudioData(data));
        if (!cancelled) setLoadedTracks(buffers.length);
      }
      const audio = { buffers, lead, duration: durationSec };
      return { ...audio, peaks: computePeaks(monoSum(context, audio), 900), mono: variant === "mono" };
    }

    (async () => {
      try {
        // AudioWorklets gibt es nur ueber HTTPS (oder localhost).
        if (!window.isSecureContext) throw new Error(t("needsHttps"));
        const context = (contextRef.current ??= new AudioContext());
        const [{ SoundTouchNode: Node }, { guess }] = await Promise.all([
          import("@soundtouchjs/audio-worklet"),
          import("web-audio-beat-detector"),
        ]);
        if (!soundTouchRef.current) {
          await Node.register(context, WORKLET_URL);
          if (cancelled) return;
          soundTouchRef.current = new Node({ context });
          soundTouchRef.current.connect(context.destination);
        }

        let audio: LoadedAudio | null;
        if (mode === "multi" && stems) {
          let failure: "memory" | "failed" = "memory";
          audio = await loadStems(context, stems).catch(() => {
            failure = "failed";
            return null;
          });
          if (cancelled) return;
          stemLoadMark.set(stems.setId, false);
          if (!audio) {
            // Dann eben die Datei selbst; der Grund steht ueber den Einstellungen.
            setStemNotice(failure);
            setMode("single");
            return;
          }
        } else {
          audio = await loadFile(context);
          if (cancelled) return;
        }

        // Auf Geraeten mit wenig Speicher nur das behalten, was gerade zu hoeren ist.
        if (audio.mono || loadedRef.current.multi?.mono) loadedRef.current = {};
        loadedRef.current[mode] = audio;
        activate(audio, mode);
        setStatus("ready");
        if (resumeRef.current) {
          resumeRef.current = false;
          startAt(anchorRef.current.offset);
          setPlaying(true);
        }

        // Laeuft in einem Web Worker und blockiert den Player nicht - die
        // BPM-Anzeige erscheint einfach etwas spaeter, sobald fertig.
        if (bpmDoneRef.current) return;
        guess(mode === "multi" ? monoSum(context, audio) : audio.buffers[0], BPM_DETECTION_RANGE)
          .then(({ bpm, offset }) => {
            if (cancelled) return;
            bpmDoneRef.current = true;
            setBaseBpm(bpm);
            // "offset" ist die erkannte Phase des ersten Beats - Vorgabe fuer die
            // Klick-Spur, sofern am Song nichts Eigenes hinterlegt ist.
            if (typeof offset === "number" && Number.isFinite(offset)) {
              setDetectedOffsetSec(((offset % (60 / bpm)) + 60 / bpm) % (60 / bpm));
            }
          })
          .catch(() => {
            // Tempo nicht sicher ermittelbar (z. B. sehr kurze/leise Datei) -
            // die Anzeige bleibt dann einfach aus.
          });
      } catch (error) {
        if (cancelled) return;
        setErrorText(error instanceof Error ? error.message : t("unknownError"));
        setStatus("error");
      }
    })();

    return () => {
      cancelled = true;
      if (setId) stemLoadMark.set(setId, false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- "stems" kommt bei jedem Server-Abgleich als neues Objekt, massgeblich ist der Satz
  }, [src, mode, stems?.setId, activate, startAt]);

  const playClick = useCallback((when: number, accent: boolean) => {
    if (contextRef.current) scheduleClick(contextRef.current, when, accent);
  }, []);

  /** Spielt "beats" Vorzähler-Klicks im aktuellen Tempo und ruft danach onDone. */
  const runCountIn = useCallback(
    (beats: number, onDone: () => void) => {
      const ctx = contextRef.current;
      if (!ctx || !clickBpm || beats <= 0) {
        onDone();
        return;
      }
      if (countInTimerRef.current) window.clearTimeout(countInTimerRef.current);
      setCountingIn(true);
      const beatReal = 60 / clickBpm / tempoRef.current;
      const t0 = ctx.currentTime + 0.12;
      for (let i = 0; i < beats; i++) {
        playClick(t0 + i * beatReal, i % beatsPerBar === 0);
      }
      const ms = Math.max(0, (t0 + beats * beatReal - ctx.currentTime) * 1000);
      countInTimerRef.current = window.setTimeout(() => {
        countInTimerRef.current = null;
        setCountingIn(false);
        onDone();
      }, ms);
    },
    [clickBpm, beatsPerBar, playClick]
  );

  /** Haelt die Wiedergabe an (auch einen laufenden Einzaehler) und setzt die Position auf "target". */
  const pauseAt = useCallback(
    (target: number) => {
      const context = contextRef.current;
      if (!context) return;
      repeatingRef.current = false;
      if (countInTimerRef.current) {
        window.clearTimeout(countInTimerRef.current);
        countInTimerRef.current = null;
        setCountingIn(false);
      }
      stopSource();
      anchorRef.current = { contextTime: context.currentTime, offset: target };
      setPosition(target);
      setPlaying(false);
    },
    [stopSource]
  );

  /**
   * Grenzen fuer Stop / Zum Anfang / Zum Ende: der gewaehlte Abschnitt, falls
   * einer aktiv ist, sonst die ganze Datei.
   */
  const playRange = useCallback(() => {
    const loop = loopRef.current;
    return loop ?? { start: 0, end: audioRef.current?.duration ?? 0 };
  }, []);

  /** Stop: anhalten und an den Anfang (des Abschnitts) zurueck. */
  const stop = useCallback(() => {
    pauseAt(playRange().start);
  }, [pauseAt, playRange]);

  /** Zum Anfang (des Abschnitts) springen - laeuft die Wiedergabe, spielt sie von dort weiter. */
  const goToStart = useCallback(() => {
    const { start } = playRange();
    if (playing && !countingIn) {
      startAt(start);
    } else {
      pauseAt(start);
    }
  }, [playRange, playing, countingIn, startAt, pauseAt]);

  /** Zum Ende (des Abschnitts) springen - haelt dort an, da dahinter nichts mehr kommt. */
  const goToEnd = useCallback(() => {
    pauseAt(playRange().end);
  }, [pauseAt, playRange]);

  const togglePlay = useCallback(async () => {
    const context = contextRef.current;
    if (!context || status !== "ready") return;
    if (context.state === "suspended") await context.resume();

    if (playing) {
      pauseAt(currentPosition());
    } else {
      const startOffset = anchorRef.current.offset;
      if (countInEnabled && effectiveCountIn > 0 && clickBpm) {
        setPlaying(true);
        runCountIn(effectiveCountIn, () => startAt(startOffset));
      } else {
        startAt(startOffset);
        setPlaying(true);
      }
    }
  }, [
    currentPosition,
    playing,
    pauseAt,
    startAt,
    status,
    countInEnabled,
    effectiveCountIn,
    clickBpm,
    runCountIn,
  ]);

  // Metronom-Karte und Übungsmodus laufen nie gleichzeitig.
  useEffect(() => {
    if (!playing) return;
    announcePlayerStart();
  }, [playing]);
  useEffect(() => {
    if (!playing) return;
    return onMetronomeStart(() => pauseAt(currentPosition()));
  }, [playing, pauseAt, currentPosition]);

  const seek = useCallback(
    (target: number) => {
      const context = contextRef.current;
      if (!context) return;
      if (playing) {
        startAt(target);
      } else {
        anchorRef.current = { contextTime: context.currentTime, offset: target };
        setPosition(target);
      }
    },
    [playing, startAt]
  );

  // Setzt nur den Tempo-Wert an Quelle und Processor (Tonhöhe bleibt konstant),
  // ohne die Position neu zu eichen - für den internen Gebrauch beim manuellen
  // Loop-Nachtriggern, wo direkt danach startAt() folgt.
  const setTempoValue = useCallback((value: number) => {
    tempoRef.current = value;
    setTempo(value);
    if (soundTouchRef.current) soundTouchRef.current.playbackRate.value = value;
  }, []);

  // Tempo wirkt sofort. Vorher wird die Position neu geeicht.
  const applyTempo = useCallback(
    (value: number) => {
      const context = contextRef.current;
      const here = currentPosition();
      setTempoValue(value);

      if (playing) {
        startAt(here);
      } else if (context) {
        anchorRef.current = { contextTime: context.currentTime, offset: here };
      }
    },
    [currentPosition, playing, startAt, setTempoValue]
  );

  const applySemitones = useCallback((value: number) => {
    setSemitones(value);
    if (soundTouchRef.current) soundTouchRef.current.pitchSemitones.value = value;
  }, []);

  // Beim Öffnen des Übungsmodus die hinterlegte Spieltonart (Song.playedKey)
  // automatisch als Tonhöhenversatz voreinstellen, statt sie manuell einstellen
  // zu müssen. Läuft bewusst nur einmal beim Bereitwerden des Players, nicht bei
  // jeder Änderung von songKey/playedKey (z. B. nach dem Übernehmen einer im
  // Übungsmodus erkannten Tonart) und nicht beim Wechsel zwischen Ein- und Mehrspur.
  const pitchPresetRef = useRef(false);
  useEffect(() => {
    if (status !== "ready" || pitchPresetRef.current) return;
    pitchPresetRef.current = true;
    if (!songKey || !playedKey) return;
    const diff = keySemitoneDiff(songKey, playedKey);
    if (!diff) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- einmalige Voreinstellung beim Bereitwerden, keine laufende Synchronisierung
    applySemitones(Math.max(-MAX_SEMITONES, Math.min(MAX_SEMITONES, diff)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status]);

  const restartStaircase = staircase.restart;
  const applyLoop = useCallback(
    (start: number | null, end: number | null) => {
      setLoopStart(start);
      setLoopEnd(end);
      loopRef.current = start !== null && end !== null && end > start ? { start, end } : null;

      const loop = loopRef.current;
      setNativeLoop(sourcesRef.current, manualLoopRef.current ? null : loop, audioRef.current?.lead ?? 0);
      // Neue Schleife: Tempo-Treppe von vorn beginnen.
      restartStaircase();
      repeatingRef.current = false;

      // Sobald ein Loop-Bereich gesetzt wird, sofort an dessen Anfang springen -
      // ausser der Abspielcursor liegt bereits darin. Sonst liefe der Titel erst
      // in den Bereich hinein, bevor er anfaengt zu wiederholen.
      if (loop) {
        const here = currentPosition();
        if (here < loop.start || here >= loop.end) {
          seek(loop.start);
        }
      }
    },
    [currentPosition, seek, restartStaircase]
  );

  // --- Metronom / Einzähler: Loop-Nachtrigger + Scheduler ------------------

  const nextStaircaseTempo = staircase.next;
  /** Nächster Schleifendurchlauf: ggf. Tempo-Treppe stufen und Einzähler. */
  const repeatLoopNow = useCallback(() => {
    const loop = loopRef.current;
    if (!loop || repeatingRef.current) return;
    repeatingRef.current = true;
    stopSource();

    const nextTempo = nextStaircaseTempo(tempoRef.current);

    const go = () => {
      if (Math.abs(nextTempo - tempoRef.current) > 1e-4) setTempoValue(nextTempo);
      startAt(loop.start);
      repeatingRef.current = false;
    };
    if (countInEnabled && effectiveCountIn > 0 && clickBpm) {
      runCountIn(effectiveCountIn, go);
    } else {
      go();
    }
  }, [
    stopSource,
    startAt,
    setTempoValue,
    runCountIn,
    nextStaircaseTempo,
    countInEnabled,
    effectiveCountIn,
    clickBpm,
  ]);

  // Kontinuierliches Metronom während der Wiedergabe: Lookahead-Scheduler, der
  // die Klicks der nächsten ~150 ms anhand des Beat-Rasters (Phase + Tempo) an
  // der Kontext-Uhr plant. Rechnet über dieselbe Anker-Mathematik wie die
  // Positionsanzeige, bleibt also bei Tempo-Wechsel, Loop und Sprung synchron.
  useEffect(() => {
    if (status !== "ready" || !clickEnabled || !clickBpm) return;
    const ctx = contextRef.current;
    if (!ctx) return;
    let lastBeat = -Infinity;
    let prevPos = 0;
    const beatDur = 60 / clickBpm;

    const id = window.setInterval(() => {
      if (!playingRef.current || countingInRef.current) return;
      const tempo = tempoRef.current;
      const anchor = anchorRef.current;
      const loop = loopRef.current;
      const pos = currentPosition();
      if (pos < prevPos - 0.05) lastBeat = -Infinity; // Loop-Wrap / Sprung
      prevPos = pos;

      const horizon = pos + 0.15 * tempo;
      let n = Math.ceil((pos - clickOffsetSec) / beatDur);
      for (let bt = clickOffsetSec + n * beatDur; bt < horizon; n += 1, bt = clickOffsetSec + n * beatDur) {
        if (bt <= pos || bt <= lastBeat + 1e-4) continue;
        if (loop && (bt < loop.start - 1e-3 || bt >= loop.end - 1e-3)) continue;
        const ctxTime = anchor.contextTime + (bt - anchor.offset) / tempo;
        if (ctxTime <= ctx.currentTime + 0.01) continue;
        const beatInBar = ((n % beatsPerBar) + beatsPerBar) % beatsPerBar;
        const level = beatPattern[beatInBar];
        if (level > 0) playClick(ctxTime, level === 2);
        lastBeat = bt;
      }
    }, 25);
    return () => window.clearInterval(id);
  }, [status, clickEnabled, clickBpm, clickOffsetSec, beatsPerBar, beatPattern, currentPosition, playClick]);

  // Loop-Supervisor: nur bei manuell nachgetriggerter Schleife (Tempo-Treppe
  // oder Einzähler pro Durchlauf) aktiv - erkennt das Erreichen des Loop-Endes
  // und stößt repeatLoopNow() an.
  useEffect(() => {
    if (status !== "ready" || !manualLoop) return;
    const id = window.setInterval(() => {
      if (!playingRef.current || countingInRef.current) return;
      const loop = loopRef.current;
      if (loop && currentPosition() >= loop.end - 0.05) repeatLoopNow();
    }, 40);
    return () => window.clearInterval(id);
  }, [status, manualLoop, currentPosition, repeatLoopNow]);

  // Fortschrittsanzeige.
  useEffect(() => {
    if (status !== "ready") return;
    let frame = 0;

    const update = () => {
      setPosition(currentPosition());
      frame = requestAnimationFrame(update);
    };

    frame = requestAnimationFrame(update);
    return () => cancelAnimationFrame(frame);
  }, [currentPosition, status]);

  const handleDetectKey = useCallback(async () => {
    const audio = audioRef.current;
    const context = contextRef.current;
    if (!audio || !context) return;
    setKeyDetection({ status: "detecting" });
    setKeyAdopted(false);
    setKeyBannerDismissed(false);
    try {
      const result = await detectKey(audio.buffers.length > 1 ? monoSum(context, audio) : audio.buffers[0]);
      setKeyDetection(result ? { status: "done", result } : { status: "error" });
    } catch {
      setKeyDetection({ status: "error" });
    }
  }, []);

  const handleAdoptKey = useCallback(
    (label: string) => {
      startAdopt(async () => {
        await updateSongKeyAction(bandId, songId, label);
        setKeyAdopted(true);
      });
    },
    [bandId, songId]
  );

  const handleAdoptBpm = useCallback(
    (bpm: number) => {
      startAdoptBpm(async () => {
        await updateSongBpmAction(bandId, songId, bpm);
        setBpmAdopted(true);
      });
    },
    [bandId, songId]
  );

  function handleSaveClickSettings() {
    if (!saveClickSettingsAction) return;
    startSave(async () => {
      const res = await saveClickSettingsAction({
        countInBeats: effectiveCountIn,
        clickOffsetMs: storedOffsetMs != null ? Math.round(storedOffsetMs) : null,
      });
      if (!res?.error) {
        setClickSettingsSaved(true);
        setTimeout(() => setClickSettingsSaved(false), 2000);
        router.refresh();
      }
    });
  }

  const clickSettingsDirty =
    (localOffsetMs != null && localOffsetMs !== (clickOffsetMs ?? null)) ||
    effectiveCountIn !== (countInBeats && countInBeats > 0 ? countInBeats : beatsPerBar);

  const nudgeOffset = (deltaMs: number) =>
    setLocalOffsetMs((current) => {
      const base = current ?? storedOffsetMs ?? Math.round((detectedOffsetSec ?? 0) * 1000);
      return Math.max(-2000, Math.min(2000, base + deltaMs));
    });

  const labels = stemLabels(stems?.tracks ?? [], (role) => tStems(`roles.${role}`));
  const ownLabels = labels.filter((_, i) => stems?.ownRoles.includes(stems.tracks[i].role));

  function changeMix(index: number, change: Partial<TrackMix>) {
    const next = mixRef.current.map((m, i) => (i === index ? { ...m, ...change } : m));
    setMix(next);
    mixRef.current = next;
    const now = contextRef.current?.currentTime ?? 0;
    // Kurz ueberblenden, ein Sprung waere als Knacken zu hoeren.
    audibleLevels(next).forEach((level, i) => gainsRef.current[i]?.gain.setTargetAtTime(level, now, 0.015));
  }

  function changeMode(next: Mode) {
    if (next === mode) return;
    const here = currentPosition();
    const wasPlaying = playing && !countingIn;
    forceStemsRef.current = next === "multi";
    setStemNotice(null);
    setMode(next);
    const loaded = loadedRef.current[next];
    pauseAt(here);
    if (loaded) {
      activate(loaded, next);
      if (wasPlaying) {
        startAt(here);
        setPlaying(true);
      }
    } else {
      resumeRef.current = wasPlaying;
      setLoadedTracks(0);
      setStatus("loading");
    }
  }

  const loopActive = loopStart !== null && loopEnd !== null && loopEnd > loopStart;
  const detectedBaseBpm = baseBpm !== null ? Math.round(baseBpm) : null;
  const bpmDiffers = detectedBaseBpm !== null && detectedBaseBpm !== songBpm;
  const getRange = useCallback(() => loopRef.current, []);
  useSpaceKey(status === "ready", togglePlay);

  // Abschnitte aus Noten haben Takte statt Zeiten.
  const timeSections = sections.flatMap((s) =>
    s.startSec !== null && s.endSec !== null ? [{ ...s, startSec: s.startSec, endSec: s.endSec }] : []
  );
  function applySection(id: string) {
    const section = timeSections.find((s) => s.id === id);
    if (section) applyLoop(section.startSec, Math.min(section.endSec, duration || section.endSec));
  }

  if (status !== "ready" || !peaks) {
    return (
      <PracticeShell song={song} fileId={fileId}>
        {status === "error" ? (
          <p role="alert" className="p-6 text-center text-sm text-danger">
            {t("loadError")}
            {errorText ? `: ${errorText}` : "."}
          </p>
        ) : (
          <p role="status" className="p-6 text-center text-sm text-muted">
            {mode === "multi" && stems
              ? tStems("loading", { current: Math.min(loadedTracks + 1, stems.tracks.length), total: stems.tracks.length })
              : t("loading")}
          </p>
        )}
      </PracticeShell>
    );
  }

  return (
    <PracticeShell song={song} fileId={fileId}>
      <main className="min-h-0 flex-1 overflow-y-auto px-3 py-4">
        <div className="mx-auto max-w-4xl space-y-4">
          <Waveform
            peaks={peaks}
            duration={duration}
            getPosition={currentPosition}
            getRange={getRange}
            onSeek={seek}
            onSelect={applyLoop}
            label={tPractice("waveform")}
            className="h-32 sm:h-40"
          />
          <p className="text-xs text-muted">{t("hint")}</p>

          {stemNotice && (
            <p role="status" className="rounded-md border border-warning/40 bg-warning/10 p-2 text-sm text-foreground">
              {tStems(stemNotice === "memory" ? "notEnoughMemory" : "loadFailed")}
            </p>
          )}

          {stems && mode === "multi" && (
            <section aria-labelledby="stem-mixer">
              <h2 id="stem-mixer" className="text-sm font-semibold text-foreground">
                {tStems("mixer")}
              </h2>
              {ownLabels.length > 0 && stems.ownLevel !== "NORMAL" && (
                <p className="mt-0.5 text-xs text-muted">
                  {tStems(stems.ownLevel === "MUTED" ? "ownMuted" : "ownQuieter", { names: ownLabels.join(", ") })}
                </p>
              )}
              <ul className="mt-1 divide-y divide-border">
                {stems.tracks.map((track, i) => (
                  <TrackMixRow
                    key={track.id}
                    name={labels[i]}
                    mix={mix[i]}
                    maxVolume={1}
                    onChange={(change) => changeMix(i, change)}
                  />
                ))}
              </ul>
              {stems.canDownload && stemSource && (
                <div className="mt-2">
                  <StemDownload
                    title={song.title}
                    stems={stems.tracks.map((track, i) => ({ id: track.id, label: labels[i] }))}
                    mix={mix}
                    source={{ ...stemSource, durationSec: stemSource.duration }}
                  />
                </div>
              )}
            </section>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-foreground">{t("section")}</span>
            <Button variant="secondary" size="sm" onClick={() => applyLoop(position, loopEnd)}>
              {t("loopFromHere")}
            </Button>
            <Button variant="secondary" size="sm" onClick={() => applyLoop(loopStart, position)}>
              {t("loopToHere")}
            </Button>
            {loopActive && (
              <>
                <span className="font-mono text-xs text-muted">
                  {formatTime(loopStart ?? 0)} – {formatTime(loopEnd ?? 0)}
                </span>
                <Button variant="ghost" size="sm" onClick={() => applyLoop(null, null)}>
                  <RotateCcw className="h-4 w-4" />
                  {t("loopOff")}
                </Button>
              </>
            )}
          </div>

          {playedKey && !keysMatch(songKey, playedKey) && (
            <p className="text-xs text-muted">{t("playedKeyApplied", { key: playedKey })}</p>
          )}

          {detectedBaseBpm !== null && bpmDiffers && !bpmAdopted && !bpmBannerDismissed && (
            <div className="flex flex-wrap items-center gap-2 rounded-md border border-primary/40 bg-primary/5 p-2 text-sm">
              <span className="text-foreground">
                {t("bpmDiffers", { detected: detectedBaseBpm, current: songBpm != null ? `${songBpm} BPM` : t("noBpm") })}
              </span>
              <Button size="sm" onClick={() => handleAdoptBpm(detectedBaseBpm)} disabled={adoptBpmPending}>
                {t("adopt")}
              </Button>
              <Button variant="ghost" size="sm" onClick={() => setBpmBannerDismissed(true)}>
                {t("discard")}
              </Button>
            </div>
          )}
          {bpmAdopted && <p className="text-xs text-muted">{t("bpmAdopted")}</p>}

          <SavedSections
            sections={timeSections.map((s) => ({
              ...s,
              range: `${formatTime(s.startSec)} – ${formatTime(s.endSec)}`,
            }))}
            onApply={applySection}
            onSave={
              loopStart !== null && loopEnd !== null && loopActive
                ? (name) => saveSectionAction({ name, startSec: loopStart, endSec: loopEnd })
                : undefined
            }
            onDelete={deleteSectionAction}
          />

          <StaircaseSettings staircase={staircase} speed={tempo} loopActive={loopActive} />

          <div className="space-y-2">
            {countInEnabled && (
              <label className="flex items-center gap-1.5 text-xs text-muted">
                {tPractice("countIn")}
                <input
                  type="number"
                  min={1}
                  max={16}
                  value={localCountIn}
                  onChange={(e) => setLocalCountIn(Math.max(1, Math.min(16, Number(e.target.value) || 1)))}
                  className="w-14 rounded border border-border bg-surface px-1.5 py-0.5 text-xs"
                />
                {t("countInBeatsLabel")}
                {countingIn && <span className="font-medium text-primary">{t("countingIn")}</span>}
              </label>
            )}
            {!clickBpm && (clickEnabled || countInEnabled) && (
              <p className="text-xs text-danger">{t("needBpmForClick")}</p>
            )}

            {clickEnabled && clickBpm && (
              <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
                <span>{t("clickOffset")}</span>
                <button
                  type="button"
                  onClick={() => nudgeOffset(-10)}
                  className="rounded border border-border p-1 hover:border-primary"
                  aria-label="-10 ms"
                >
                  <Minus className="h-3 w-3" />
                </button>
                <span className="font-mono">{Math.round((storedOffsetMs ?? (detectedOffsetSec ?? 0) * 1000))} ms</span>
                <button
                  type="button"
                  onClick={() => nudgeOffset(10)}
                  className="rounded border border-border p-1 hover:border-primary"
                  aria-label="+10 ms"
                >
                  <Plus className="h-3 w-3" />
                </button>
                {detectedOffsetSec !== null && (
                  <button
                    type="button"
                    onClick={() => setLocalOffsetMs(Math.round(detectedOffsetSec * 1000))}
                    className="underline hover:text-foreground"
                  >
                    {t("clickOffsetAuto")}
                  </button>
                )}
              </div>
            )}
            {canManageSong && saveClickSettingsAction && clickSettingsDirty && (
              <Button variant="secondary" size="sm" onClick={handleSaveClickSettings} disabled={savePending}>
                {clickSettingsSaved ? t("clickSettingsSaved") : t("saveClickSettings")}
              </Button>
            )}
          </div>

          {keyDetectionEnabled && (
            <div className="border-t border-border pt-3">
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={handleDetectKey}
                  disabled={keyDetection.status === "detecting"}
                >
                  <Wand2 className="h-4 w-4" />
                  {keyDetection.status === "detecting" ? t("analyzing") : t("detectKey")}
                </Button>
                {keyDetection.status === "done" && (
                  <span className="text-sm text-muted">
                    {t("detected")} <span className="font-medium text-foreground">{keyDetection.result.label}</span>
                    {keyDetection.result.ambiguousWith && (
                      <>
                        {" "}
                        {t("ambiguousHint", { label: keyDetection.result.ambiguousWith.label })}
                      </>
                    )}
                  </span>
                )}
                {keyDetection.status === "error" && (
                  <span className="text-sm text-danger">{t("detectionFailed")}</span>
                )}
              </div>

              {keyDetection.status === "done" &&
                !keyAdopted &&
                !keyBannerDismissed &&
                !keysMatch(songKey, keyDetection.result.label) && (
                  <div className="mt-2 flex flex-wrap items-center gap-2 rounded-md border border-primary/40 bg-primary/5 p-2 text-sm">
                    <span className="text-foreground">
                      {t("keyDiffers", { key: songKey || t("noKey") })}
                    </span>
                    <Button
                      size="sm"
                      onClick={() => handleAdoptKey(keyDetection.result.label)}
                      disabled={adoptPending}
                    >
                      {t("adopt")}
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => setKeyBannerDismissed(true)}>
                      {t("discard")}
                    </Button>
                  </div>
                )}
              {keyAdopted && <p className="mt-2 text-xs text-muted">{t("keyAdopted")}</p>}
            </div>
          )}
        </div>
      </main>

      <ControlBar
        timeline={
          <p className="text-center font-mono text-sm text-muted">
            {formatTimeMs(position)} / {formatTimeMs(duration)} · −{formatTimeMs(duration - position)}
          </p>
        }
        ready
        playing={playing}
        onPlayPause={togglePlay}
        onToStart={goToStart}
        onStop={stop}
        onToEnd={goToEnd}
        metronome={{ on: clickEnabled, onToggle: () => setClickEnabled(!clickEnabled) }}
        countIn={{ on: countInEnabled, onToggle: () => setCountInEnabled(!countInEnabled) }}
        loop={{
          on: loopActive,
          onToggle: () => (loopActive ? applyLoop(null, null) : applyLoop(0, duration)),
        }}
        source={
          stems && (
            <SegmentedSwitch
              label={tStems("mode")}
              options={[
                { value: "single", label: tStems("single") },
                { value: "multi", label: tStems("multi") },
              ]}
              value={mode}
              onChange={changeMode}
            />
          )
        }
        speed={tempo}
        onSpeed={applyTempo}
        bpm={baseBpm}
        pitch={semitones}
        onPitch={applySemitones}
        songKey={songKey}
        playedKey={playedKey}
      />
    </PracticeShell>
  );
}
