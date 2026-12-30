import type * as AlphaTabModule from "@coderline/alphatab";
import { playClick } from "@/lib/click";
import { canShiftPitch, createPitchShifter } from "@/lib/score/pitch-shifter";
import type {
  ScoreBarRange,
  ScoreDisplay,
  ScoreEngine,
  ScoreEvents,
  ScoreHeaderKind,
  ScoreHeaderLine,
  ScoreInfo,
  ScoreSource,
  ScoreTrack,
} from "@/lib/score/engine";

/**
 * Umsetzung mit alphaTab 1.10.0 (MPL-2.0). Die Bibliothek wird unveraendert aus
 * public/vendor/alphatab geladen (scripts/copy-browser-packages.mjs) statt
 * mitgebuendelt: Sie startet daraus auch ihre Worker und den AudioWorklet.
 *
 * Das alphaTab-Logo im Notenbild muss sichtbar bleiben, also nicht verdecken,
 * abschneiden oder ausblenden: https://alphatab.net/docs/attribution
 */

type AlphaTab = typeof AlphaTabModule;
type Score = AlphaTabModule.model.Score;
type Track = AlphaTabModule.model.Track;

const BASE_URL = "/vendor/alphatab/";
const SCRIPT_URL = `${BASE_URL}alphaTab.min.js`;
/** Bei 1 geht der Klick von alphaTab neben der Musik unter. */
const CLICK_VOLUME = 4;

/** Farben des Notenbilds; "light" sind die Vorgaben von alphaTab. */
const COLORS = {
  light: {
    mainGlyphColor: "#000000",
    secondaryGlyphColor: "rgba(0,0,0,0.4)",
    scoreInfoColor: "#000000",
    staffLineColor: "#a5a5a5",
    barSeparatorColor: "#222211",
    barNumberColor: "#c80000",
  },
  dark: {
    mainGlyphColor: "#ffffff",
    secondaryGlyphColor: "rgba(255,255,255,0.5)",
    scoreInfoColor: "#ffffff",
    staffLineColor: "#7d758c",
    barSeparatorColor: "#d5cfe0",
    barNumberColor: "#f87171",
  },
} as const;

let library: Promise<AlphaTab> | null = null;

function loadLibrary(): Promise<AlphaTab> {
  library ??= new Promise<AlphaTab>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = SCRIPT_URL;
    script.onload = () => {
      const loaded = (window as unknown as { alphaTab?: AlphaTab }).alphaTab;
      if (loaded) resolve(loaded);
      else reject(new Error("alphaTab fehlt"));
    };
    script.onerror = () => {
      script.remove();
      reject(new Error("alphaTab konnte nicht geladen werden"));
    };
    document.head.append(script);
  }).catch((error) => {
    library = null; // beim naechsten Oeffnen neu versuchen
    throw error;
  });
  return library;
}

// Schlagzeug, Gesang usw. haben keine Tabulatur.
const hasTabs = (track: Track) => track.staves.some((s) => s.isStringed && !s.isPercussion);

export async function createScoreEngine(
  elements: { score: HTMLElement; scroll: HTMLElement },
  events: ScoreEvents
): Promise<ScoreEngine> {
  const alphaTab = await loadLibrary();
  const { PlayerMode, LayoutMode } = alphaTab;
  const MODES: Record<ScoreSource, AlphaTabModule.PlayerMode> = {
    audio: PlayerMode.EnabledBackingTrack,
    synth: PlayerMode.EnabledSynthesizer,
    both: PlayerMode.EnabledBackingTrackWithSynthesizer,
  };

  let score: Score | null = null;
  let current = 0;
  let display: ScoreDisplay = { view: "both", layout: "page", zoom: 1, dark: false };
  let source: ScoreSource = "synth";
  let soundFont: Uint8Array | null = null;
  // Zwischen den Arten mit Aufnahme bleibt der Player samt Klangpaket bestehen, sonst ist er neu.
  let playerKind: "synth" | "recording" | null = null;
  let fontLoaded = false;
  let destroyed = false;
  let range: ScoreBarRange | null = null;
  // Nach dem Wechsel der Tonquelle hier weitermachen.
  let resume: { tick: number; play: boolean } | null = null;
  // Einzaehler zur Originalaufnahme (den von alphaTab gibt es dort nicht).
  let clicks: AudioContext | null = null;
  let countInTimer: number | null = null;
  // Schleife mit Einzaehler: nach dem Ende des Durchlaufs neu starten.
  let restart = false;
  // alphaTab tauscht beim Wechsel der Tonquelle den Player aus, und der neue
  // kennt die bisherigen Einstellungen nicht. Deshalb hier mitgefuehrt.
  const player = { speed: 1, metronome: false, countIn: false, loop: false, audioVolume: 1 };
  const mixer = new Map<number, { volume: number; mute: boolean; solo: boolean }>();

  const api = new alphaTab.AlphaTabApi(elements.score, {
    core: { scriptFile: new URL(SCRIPT_URL, location.href).href, fontDirectory: `${BASE_URL}font/` },
    player: {
      playerMode: PlayerMode.EnabledSynthesizer,
      soundFont: null,
      // alphaTab merkt sich dieses Element, spaeter nicht mehr aenderbar.
      scrollElement: elements.scroll,
      scrollOffsetY: -20,
      scrollOffsetX: -40,
    },
  });

  // alphaTab bricht die Kopfzeilen nicht um, auf schmalen Bildschirmen lagen sie
  // uebereinander. Die Seite zeigt sie deshalb selbst an (ScoreInfo.header).
  const { NotationElement } = alphaTab;
  for (const element of [
    NotationElement.ScoreTitle,
    NotationElement.ScoreSubTitle,
    NotationElement.ScoreArtist,
    NotationElement.ScoreAlbum,
    NotationElement.ScoreWords,
    NotationElement.ScoreMusic,
    NotationElement.ScoreWordsAndMusic,
  ]) {
    api.settings.notation.elements.set(element, false);
  }

  // Das Metronom kommt vom Synthesizer: Zur reinen Aufnahme laeuft er mit stummen Spuren mit.
  const mode = (): ScoreSource => (source === "audio" && player.metronome ? "both" : source);
  const synthActive = () => mode() !== "audio";

  let semitones = 0;
  const canShiftAudio = canShiftPitch();
  const shifter = createPitchShifter();

  async function applyPitch() {
    if (synthActive() && score) api.changeTrackTranspositionPitch(score.tracks, semitones);
    if (source === "synth" || !canShiftAudio) return;
    const element = audioElement();
    if (element) await shifter.apply(element, semitones);
  }

  /** Das <audio>-Element mit der Aufnahme; beim Wechsel der Tonquelle entsteht ein neues. */
  function audioElement() {
    return (api.player?.output as { audioElement?: HTMLAudioElement } | undefined)?.audioElement;
  }

  function applyRange() {
    const first = range && score?.masterBars[range.from - 1];
    const last = range && score?.masterBars[range.to - 1];
    const ticks = api.tickCache;
    if (!first || !last || !ticks) {
      api.playbackRange = null;
      return 0;
    }
    const next = new alphaTab.synth.PlaybackRange();
    next.startTick = ticks.getMasterBar(first).start;
    next.endTick = ticks.getMasterBar(last).end;
    api.playbackRange = next;
    return next.startTick;
  }

  const barAt = (tick: number) =>
    api.tickCache?.masterBars.find((bar) => tick >= bar.start && tick < bar.end)?.masterBar;

  function cancelCountIn() {
    if (countInTimer === null) return false;
    window.clearTimeout(countInTimer);
    countInTimer = null;
    void clicks?.close();
    clicks = null;
    return true;
  }

  function play() {
    if (source === "synth" || !player.countIn) {
      api.play();
      return;
    }
    const bar = barAt(api.tickPosition) ?? score?.masterBars[0];
    if (!bar || !score) return;
    let bpm = score.tempo;
    for (const { tempoAutomations } of score.masterBars.slice(0, bar.index + 1)) {
      bpm = tempoAutomations.at(-1)?.value ?? bpm;
    }
    const beat = ((60 / bpm) * (4 / bar.timeSignatureDenominator)) / player.speed;
    cancelCountIn();
    const context = new AudioContext();
    clicks = context;
    void context.resume();
    const start = context.currentTime + 0.1;
    for (let i = 0; i < bar.timeSignatureNumerator; i++) playClick(context, start + i * beat, i === 0);
    events.onPlaying(true);
    countInTimer = window.setTimeout(() => {
      cancelCountIn();
      api.play();
    }, (0.1 + bar.timeSignatureNumerator * beat) * 1000);
  }

  /** Zeit in der Aufnahme (ms) und Stelle in den Noten (Ticks) an den Abgleichpunkten der Datei. */
  let syncPoints: { ms: number; tick: number }[] = [];
  function interpolate(value: number, from: "ms" | "tick", to: "ms" | "tick") {
    const last = syncPoints.length - 1;
    if (last < 1) return 0;
    const index = syncPoints.findIndex((p, i) => i > 0 && p[from] >= value);
    const b = syncPoints[index < 0 ? last : index];
    const a = syncPoints[(index < 0 ? last : index) - 1];
    const span = b[from] - a[from];
    return Math.max(0, a[to] + (span > 0 ? (value - a[from]) / span : 0) * (b[to] - a[to]));
  }

  function restorePlayer() {
    api.playbackSpeed = player.speed;
    api.isLooping = player.loop && !player.countIn;
    api.masterVolume = source === "synth" ? 1 : player.audioVolume;
    api.metronomeVolume = synthActive() && player.metronome ? CLICK_VOLUME : 0;
    // Zur Originalaufnahme gibt es keinen Einzaehler.
    api.countInVolume = source === "synth" && player.countIn ? CLICK_VOLUME : 0;
    applyPitch().catch((e) => events.onError(e));
    if (!synthActive() || !score) return;
    for (const track of score.tracks) {
      const { volume, mute, solo } = mixer.get(track.index) ?? { volume: 1, mute: false, solo: false };
      api.changeTrackVolume([track], volume);
      api.changeTrackMute([track], mute || source === "audio");
      api.changeTrackSolo([track], solo && source !== "audio");
    }
  }

  function finishSwitch() {
    restorePlayer();
    applyRange();
    const target = resume;
    resume = null;
    if (target) api.tickPosition = target.tick;
    events.onReady(true);
    if (!target?.play) return;
    // Ein neues <audio>-Element laedt noch und wuerde den Start sonst wieder abbrechen.
    const element = source === "synth" ? undefined : audioElement();
    if (element && element.readyState < HTMLMediaElement.HAVE_FUTURE_DATA) {
      element.addEventListener("canplay", () => !destroyed && element === audioElement() && api.play(), { once: true });
    } else api.play();
  }

  /** Haelt die Wiedergabe an; danach folgt playerReady. */
  function loadFont(bytes: Uint8Array) {
    fontLoaded = true;
    api.loadSoundFont(bytes.slice(), false); // Kopie, weil alphaTab die Daten uebergibt
  }

  function applySource() {
    events.onReady(false);
    const kind = mode() === "synth" ? "synth" : "recording";
    if (kind !== playerKind) fontLoaded = false;
    playerKind = kind;
    api.settings.player.playerMode = MODES[mode()];
    api.updateSettings();
    if (synthActive() && soundFont && !fontLoaded) loadFont(soundFont);
    // Ohne neuen Player und ohne Klangpaket meldet sich alphaTab nicht noch einmal.
    else if (api.isReadyForPlayback) finishSwitch();
  }

  /** Haelt an und merkt sich die Stelle, an der es nach playerReady weitergeht. */
  function suspend() {
    resume ??= {
      tick: api.tickPosition,
      play: api.playerState === alphaTab.synth.PlayerState.Playing || countInTimer !== null,
    };
    cancelCountIn();
    api.pause();
  }

  function switchSource() {
    suspend();
    applySource();
  }

  function applyDisplay() {
    const track = score?.tracks[current];
    if (!track) return;
    // Die Datei kann Noten oder Tabs ausgeblendet haben, die Auswahl hier geht vor.
    const view = hasTabs(track) ? display.view : "notes";
    for (const staff of track.staves) {
      staff.showTablature = view !== "notes";
      staff.showStandardNotation = view !== "tabs";
    }
    const { resources } = api.settings.display;
    const colors = COLORS[display.dark ? "dark" : "light"];
    for (const key of Object.keys(colors) as (keyof typeof colors)[]) {
      resources[key] = alphaTab.model.Color.fromJson(colors[key])!;
    }
    api.settings.display.scale = display.zoom;
    api.settings.display.layoutMode = display.layout === "horizontal" ? LayoutMode.Horizontal : LayoutMode.Page;
    api.updateSettings();
  }

  function describe(track: Track): ScoreTrack {
    const staff = track.staves[0];
    const tabs = hasTabs(track);
    return {
      index: track.index,
      name: track.name.trim(),
      kind: staff?.isPercussion ? "percussion" : tabs ? "tabs" : "notes",
      tuning: tabs
        ? staff.tuning
            .map((value) => alphaTab.model.Tuning.getTextForTuning(value, false))
            .reverse()
            .join(" ")
        : null,
      strings: tabs ? staff.tuning.length : 0,
      capo: staff?.capo ?? 0,
    };
  }

  /** Kopfzeilen in der Reihenfolge und mit den Vorlagen und Ausrichtungen von alphaTab. */
  function describeHeader(score: Score): ScoreHeaderLine[] {
    const { ScoreStyle, ScoreSubElement } = alphaTab.model;
    const credits: [ScoreHeaderKind, AlphaTabModule.model.ScoreSubElement][] =
      score.words === score.music
        ? [["music", ScoreSubElement.WordsAndMusic]]
        : [
            ["words", ScoreSubElement.Words],
            ["music", ScoreSubElement.Music],
          ];
    const lines: typeof credits = [
      ["title", ScoreSubElement.Title],
      ["subtitle", ScoreSubElement.SubTitle],
      ["artist", ScoreSubElement.Artist],
      ["album", ScoreSubElement.Album],
      ...credits,
    ];
    return lines.flatMap(([kind, element]) => {
      const style =
        score.style?.headerAndFooter.get(element) ?? ScoreStyle.defaultHeaderAndFooter.get(element);
      const text = style?.buildText(score).trim();
      if (!style || !text) return [];
      return [{ kind, text, align: (["left", "center", "right"] as const)[style.textAlign] ?? "center" }];
    });
  }

  const mix = (index: number) => {
    const entry = mixer.get(index) ?? { volume: 1, mute: false, solo: false };
    mixer.set(index, entry);
    return entry;
  };
  const tracksAt = (index: number) => (score?.tracks[index] ? [score.tracks[index]] : []);

  api.playerReady.on(() => {
    if (!destroyed) finishSwitch();
  });
  api.playerStateChanged.on((e) => {
    const playing = e.state === alphaTab.synth.PlayerState.Playing;
    if (restart && !playing) {
      restart = false;
      api.tickPosition = applyRange();
      play();
      return;
    }
    events.onPlaying(playing);
  });
  api.playerFinished.on(() => {
    events.onPassFinished();
    restart = player.loop && player.countIn;
  });
  api.playerPositionChanged.on((e) =>
    events.onPosition({ timeMs: e.currentTime, endMs: e.endTime, tick: e.currentTick, endTick: e.endTick })
  );
  api.playbackRangeChanged.on(({ playbackRange }) => {
    // Waehrend des Wechsels der Tonquelle gilt die bisherige Markierung weiter.
    if (resume) return;
    const from = playbackRange && barAt(playbackRange.startTick)?.index;
    const to = playbackRange && barAt(playbackRange.endTick - 1)?.index;
    range = from == null || to == null ? null : { from: from + 1, to: to + 1 };
    events.onRange(range);
  });
  api.postRenderFinished.on(() => events.onRendered());
  api.error.on((e) => events.onError(e));

  return {
    load(bytes, nextDisplay) {
      score = alphaTab.importer.ScoreLoader.loadScoreFromBytes(bytes, api.settings);
      if (score.tracks.length === 0) throw new Error("Keine Spuren");
      mixer.clear();
      display = nextDisplay;
      current = (score.tracks.find(hasTabs) ?? score.tracks[0]).index;
      const hasAudio = Boolean(score.backingTrack?.rawAudioFile);
      if (hasAudio) {
        const { MidiFileGenerator } = alphaTab.midi;
        // Ohne Abgleichpunkte laeuft die Aufnahme im notierten Tempo.
        const points = MidiFileGenerator.generateSyncPoints(score);
        syncPoints = (points.length > 1 ? points : MidiFileGenerator.generateSyncPoints(score, true)).map((p) => ({
          ms: p.syncTime,
          tick: p.synthTick,
        }));
      }
      source = hasAudio ? "audio" : "synth";
      applyDisplay();
      applySource();
      api.renderScore(score, [current]);
      const info: ScoreInfo = {
        title: score.title.trim(),
        artist: score.artist.trim(),
        header: describeHeader(score),
        tracks: score.tracks.map(describe),
        bars: score.masterBars.length,
        hasAudio,
      };
      return { info, track: current };
    },
    showTrack(index) {
      const [track] = tracksAt(index);
      if (!track) return;
      current = index;
      applyDisplay();
      api.renderTracks([track]);
    },
    setDisplay(next) {
      display = next;
      if (!score) return;
      applyDisplay();
      api.render();
    },
    setSoundFont(bytes) {
      soundFont = bytes;
      fontLoaded = false;
      if (!synthActive()) return;
      suspend();
      loadFont(bytes);
    },
    setSource(next) {
      source = next;
      switchSource();
    },
    playPause() {
      if (cancelCountIn()) events.onPlaying(false);
      else if (api.playerState === alphaTab.synth.PlayerState.Playing) api.pause();
      else play();
    },
    toStart() {
      api.tickPosition = api.playbackRange?.startTick ?? 0;
    },
    stop() {
      if (cancelCountIn()) events.onPlaying(false);
      api.stop();
    },
    seek(tick) {
      api.tickPosition = tick;
    },
    setSpeed(factor) {
      player.speed = factor;
      api.playbackSpeed = factor;
    },
    canShiftAudio,
    setPitch(value) {
      semitones = value;
      return applyPitch();
    },
    setMetronome(on) {
      const before = mode();
      player.metronome = on;
      if (mode() === before) restorePlayer();
      else switchSource();
    },
    setCountIn(on) {
      player.countIn = on;
      restorePlayer();
    },
    setLoop(on) {
      player.loop = on;
      api.isLooping = on && !player.countIn;
    },
    setRange(next) {
      range = next;
      const start = applyRange();
      if (next) api.tickPosition = start;
    },
    recording() {
      const bytes = score?.backingTrack?.rawAudioFile;
      if (!bytes) return null;
      return {
        bytes,
        position: () => interpolate(api.tickPosition, "tick", "ms") / 1000,
        seek(time) {
          api.tickPosition = Math.round(interpolate(time * 1000, "ms", "tick"));
        },
        barAt: (time) => (barAt(interpolate(time * 1000, "ms", "tick"))?.index ?? score!.masterBars.length - 1) + 1,
        timesOf(bars) {
          const first = score?.masterBars[bars.from - 1];
          const last = score?.masterBars[bars.to - 1];
          const ticks = api.tickCache;
          if (!first || !last || !ticks) return null;
          return {
            start: interpolate(ticks.getMasterBar(first).start, "tick", "ms") / 1000,
            end: interpolate(ticks.getMasterBar(last).end, "tick", "ms") / 1000,
          };
        },
      };
    },
    setAudioVolume(volume) {
      player.audioVolume = volume;
      if (source !== "synth") api.masterVolume = volume;
    },
    setTrackVolume(index, volume) {
      mix(index).volume = volume;
      api.changeTrackVolume(tracksAt(index), volume);
    },
    setTrackMute(index, on) {
      mix(index).mute = on;
      if (source === "audio") return;
      api.changeTrackMute(tracksAt(index), on);
    },
    setTrackSolo(index, on) {
      mix(index).solo = on;
      if (source === "audio") return;
      api.changeTrackSolo(tracksAt(index), on);
    },
    destroy() {
      destroyed = true;
      cancelCountIn();
      shifter.destroy();
      api.destroy();
    },
  };
}
