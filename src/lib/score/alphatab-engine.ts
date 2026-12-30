import type * as AlphaTabModule from "@coderline/alphatab";
import { canShiftPitch, createPitchShifter } from "@/lib/score/pitch-shifter";
import type {
  ScoreDisplay,
  ScoreEngine,
  ScoreEvents,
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
  let display: ScoreDisplay = { view: "both", layout: "page", zoom: 1 };
  let source: ScoreSource = "synth";
  let soundFont: Uint8Array | null = null;
  let destroyed = false;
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

  const synthActive = () => source !== "audio";

  let semitones = 0;
  const canShiftAudio = canShiftPitch();
  const shifter = createPitchShifter();

  async function applyPitch() {
    if (synthActive() && score) api.changeTrackTranspositionPitch(score.tracks, semitones);
    if (source === "synth" || !canShiftAudio) return;
    // Das <audio>-Element mit der Aufnahme; beim Wechsel der Tonquelle entsteht ein neues.
    const { audioElement } = (api.player?.output ?? {}) as { audioElement?: HTMLAudioElement };
    if (audioElement) await shifter.apply(audioElement, semitones);
  }

  function restorePlayer() {
    api.playbackSpeed = player.speed;
    api.isLooping = player.loop;
    api.masterVolume = source === "synth" ? 1 : player.audioVolume;
    api.metronomeVolume = synthActive() && player.metronome ? CLICK_VOLUME : 0;
    // Zur Originalaufnahme gibt es keinen Einzaehler.
    api.countInVolume = source === "synth" && player.countIn ? CLICK_VOLUME : 0;
    applyPitch().catch((e) => events.onError(e));
    if (!synthActive() || !score) return;
    for (const track of score.tracks) {
      const { volume, mute, solo } = mixer.get(track.index) ?? { volume: 1, mute: false, solo: false };
      api.changeTrackVolume([track], volume);
      api.changeTrackMute([track], mute);
      api.changeTrackSolo([track], solo);
    }
  }

  function applySource() {
    events.onReady(false);
    api.settings.player.playerMode = MODES[source];
    api.updateSettings();
    // Auch noetig, wenn alphaTab den Player neu erzeugt hat. Kopie, weil alphaTab die Daten uebergibt.
    if (synthActive() && soundFont) api.loadSoundFont(soundFont.slice(), false);
    // Zwischen den beiden Arten mit Aufnahme bleibt der Player bestehen und meldet sich nicht neu.
    if (api.isReadyForPlayback) {
      restorePlayer();
      events.onReady(true);
    }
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

  const mix = (index: number) => {
    const entry = mixer.get(index) ?? { volume: 1, mute: false, solo: false };
    mixer.set(index, entry);
    return entry;
  };
  const tracksAt = (index: number) => (score?.tracks[index] ? [score.tracks[index]] : []);

  api.playerReady.on(() => {
    if (destroyed) return;
    restorePlayer();
    events.onReady(true);
  });
  api.playerStateChanged.on((e) => events.onPlaying(e.state === alphaTab.synth.PlayerState.Playing));
  api.playerPositionChanged.on((e) =>
    events.onPosition({ timeMs: e.currentTime, endMs: e.endTime, tick: e.currentTick, endTick: e.endTick })
  );
  api.playbackRangeChanged.on(({ playbackRange }) => {
    const bars = api.tickCache?.masterBars;
    if (!playbackRange || !bars) return events.onRange(null);
    const barAt = (tick: number) => bars.find((bar) => tick >= bar.start && tick < bar.end)?.masterBar.index;
    const from = barAt(playbackRange.startTick);
    const to = barAt(playbackRange.endTick - 1);
    events.onRange(from === undefined || to === undefined ? null : { from: from + 1, to: to + 1 });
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
      source = hasAudio ? "audio" : "synth";
      applyDisplay();
      applySource();
      api.renderScore(score, [current]);
      const info: ScoreInfo = {
        title: score.title.trim(),
        artist: score.artist.trim(),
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
      if (synthActive()) api.loadSoundFont(bytes.slice(), false);
    },
    setSource(next) {
      api.stop();
      source = next;
      applySource();
    },
    playPause: () => void api.playPause(),
    toStart: () => api.stop(),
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
      player.metronome = on;
      restorePlayer();
    },
    setCountIn(on) {
      player.countIn = on;
      restorePlayer();
    },
    setLoop(on) {
      player.loop = on;
      api.isLooping = on;
    },
    setRange(range) {
      const first = range && score?.masterBars[range.from - 1];
      const last = range && score?.masterBars[range.to - 1];
      const ticks = api.tickCache;
      if (!first || !last || !ticks) {
        api.playbackRange = null;
        return;
      }
      const next = new alphaTab.synth.PlaybackRange();
      next.startTick = ticks.getMasterBar(first).start;
      next.endTick = ticks.getMasterBar(last).end;
      api.playbackRange = next;
      api.tickPosition = next.startTick;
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
      api.changeTrackMute(tracksAt(index), on);
    },
    setTrackSolo(index, on) {
      mix(index).solo = on;
      api.changeTrackSolo(tracksAt(index), on);
    },
    destroy() {
      destroyed = true;
      shifter.destroy();
      api.destroy();
    },
  };
}
