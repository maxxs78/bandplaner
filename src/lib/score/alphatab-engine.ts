import type * as AlphaTabModule from "@coderline/alphatab";
import { playClick } from "@/lib/click";
import {
  applyColors,
  coreSettings,
  hasTabs,
  hideHeader,
  loadLibrary,
  type Score,
  type Track,
} from "@/lib/score/alphatab-library";
import { createMediaOutput, type MediaOutput } from "@/lib/score/media-output";
import { canShiftPitch, createPitchShifter } from "@/lib/score/pitch-shifter";
import {
  barGrid,
  countInBefore,
  flatSyncPoints,
  gridTimeline,
  type PlayedBar,
  type SyncPoints,
} from "@/lib/score/sync";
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

/** Umsetzung mit alphaTab, siehe alphatab-library.ts. */

/** Woher die Aufnahme kommt: aus der Notendatei oder als eigene Audio- oder Videodatei. */
type PlayerKind = "embedded" | "media";

/** Bei 1 geht der Klick von alphaTab neben der Musik unter. */
const CLICK_VOLUME = 4;
/** Zeit vom Start einer Aufnahme bis zum Ton, bis sie auf dem Geraet gemessen ist. */
const DEFAULT_START_DELAY_SEC = 0.025;

/** Ein Auftakt ist Takt 0, ein geteilter Takt mitten im Stueck traegt die Nummer davor mit "b". */
function barNumbers(score: Score) {
  let previous = "0";
  return score.masterBars.map((bar, i) => {
    if (bar.barNumberText) return (previous = bar.barNumberText);
    return i === 0 ? "0" : `${previous}b`;
  });
}

export async function createScoreEngine(
  elements: { score: HTMLElement; scroll: HTMLElement },
  events: ScoreEvents,
  /** Zaehlzeiten des Vorzaehlers, null = ein Takt. */
  countInBeats: number | null = null
): Promise<ScoreEngine> {
  const alphaTab = await loadLibrary();
  const { PlayerMode, LayoutMode } = alphaTab;
  const MODES: Record<PlayerKind, Record<ScoreSource, AlphaTabModule.PlayerMode>> = {
    embedded: {
      audio: PlayerMode.EnabledBackingTrack,
      synth: PlayerMode.EnabledSynthesizer,
      both: PlayerMode.EnabledBackingTrackWithSynthesizer,
    },
    media: {
      audio: PlayerMode.EnabledExternalMedia,
      synth: PlayerMode.EnabledSynthesizer,
      both: PlayerMode.EnabledExternalMediaWithSynthesizer,
    },
  };

  let score: Score | null = null;
  let current = 0;
  let display: ScoreDisplay = { view: "both", layout: "page", zoom: 1, dark: false };
  let source: ScoreSource = "synth";
  let soundFont: Uint8Array | null = null;
  // Zwischen den Arten mit Aufnahme bleibt der Player samt Klangpaket bestehen, sonst ist er neu.
  let playerKind: "synth" | PlayerKind | null = null;
  // Eigene Aufnahme statt der in der Datei enthaltenen.
  let output: MediaOutput | null = null;
  let filePoints: AlphaTabModule.model.FlatSyncPoint[] = [];
  let startDelaySec = DEFAULT_START_DELAY_SEC;
  let fontLoaded = false;
  let destroyed = false;
  let range: ScoreBarRange | null = null;
  // Nach dem Wechsel der Tonquelle hier weitermachen.
  let resume: { tick: number; play: boolean } | null = null;
  // Vorzaehler zu einer Aufnahme (den von alphaTab gibt es dort nicht) oder mit eigener Anzahl.
  let clicks: AudioContext | null = null;
  let countInTimer: number | null = null;
  // Schleife mit Vorzaehler: nach dem Ende des Durchlaufs neu starten.
  let restart = false;
  // alphaTab tauscht beim Wechsel der Tonquelle den Player aus, und der neue
  // kennt die bisherigen Einstellungen nicht. Deshalb hier mitgefuehrt.
  const player = { speed: 1, metronome: false, countIn: false, loop: false, audioVolume: 1 };
  const mixer = new Map<number, { volume: number; mute: boolean; solo: boolean }>();

  const api = new alphaTab.AlphaTabApi(elements.score, {
    core: coreSettings(),
    player: {
      playerMode: PlayerMode.EnabledSynthesizer,
      soundFont: null,
      // alphaTab merkt sich dieses Element, spaeter nicht mehr aenderbar.
      scrollElement: elements.scroll,
      scrollOffsetY: -20,
      scrollOffsetX: -40,
    },
  });

  hideHeader(alphaTab, api); // zeigt die Seite selbst an (ScoreInfo.header)

  // Das Metronom kommt vom Synthesizer: Zur reinen Aufnahme laeuft er mit stummen Spuren mit.
  const mode = (): ScoreSource => (source === "audio" && player.metronome ? "both" : source);
  const synthActive = () => mode() !== "audio";
  const recordingKind = (): PlayerKind => (output ? "media" : "embedded");
  const ownCountIn = () => player.countIn && (source !== "synth" || countInBeats !== null);

  let semitones = 0;
  const canShiftAudio = canShiftPitch();
  const shifter = createPitchShifter();

  async function applyPitch() {
    if (synthActive() && score) api.changeTrackTranspositionPitch(score.tracks, semitones);
    if (source === "synth" || !canShiftAudio) return;
    const element = audioElement();
    if (element) await shifter.apply(element, semitones);
  }

  /** Element mit der Aufnahme; bei der aus der Datei entsteht beim Wechsel der Tonquelle ein neues. */
  function audioElement(): HTMLMediaElement | undefined {
    if (output) return output.media;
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

  function playedBars(): PlayedBar[] {
    const passes = new Map<number, number>();
    return (api.tickCache?.masterBars ?? []).map((bar) => {
      const { index, timeSignatureNumerator, timeSignatureDenominator } = bar.masterBar;
      const pass = passes.get(index) ?? 0;
      passes.set(index, pass + 1);
      return {
        index,
        pass,
        startMs: bar.startTime,
        endMs: bar.endTime,
        startTick: bar.start,
        endTick: bar.end,
        numerator: timeSignatureNumerator,
        denominator: timeSignatureDenominator,
      };
    });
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

  /** Beginn aller gespielten Takte und Ende des Stuecks in Millisekunden der laufenden Tonquelle. */
  function barTimes(bars: PlayedBar[]) {
    const end = bars[bars.length - 1];
    return source === "synth"
      ? [...bars.map((b) => b.startMs), end.endMs]
      : [...bars.map((b) => b.startTick), end.endTick].map((tick) => interpolate(tick, "tick", "ms"));
  }

  function play() {
    const bars = playedBars();
    if (!ownCountIn() || bars.length === 0) {
      api.play();
      return;
    }
    const tick = api.tickPosition;
    const times = barTimes(bars);
    const found = bars.findIndex((b) => tick < b.endTick);
    const i = found < 0 ? bars.length - 1 : found;
    const share = (tick - bars[i].startTick) / (bars[i].endTick - bars[i].startTick);
    const position = (times[i] + share * (times[i + 1] - times[i])) / 1000;
    const beats = countInBefore(gridTimeline(barGrid(bars, times)), { beatUnit: null }, position, countInBeats);

    cancelCountIn();
    const context = new AudioContext();
    clicks = context;
    void context.resume();
    const element = source === "synth" ? undefined : audioElement();
    if (element && element.paused) {
      // Das iPhone erlaubt den spaeteren Start nur, wenn er schon einmal direkt durch eine Eingabe erfolgte.
      element.play().catch(() => {});
      element.pause();
    }
    const end = context.currentTime + 0.1 - beats[0].time / player.speed;
    for (const { time, accent } of beats) playClick(context, end + time / player.speed, accent);
    events.onPlaying(true);
    const delay = element ? startDelaySec + shifter.delay(element) - (context.outputLatency || 0) : 0;
    countInTimer = window.setTimeout(
      () => {
        countInTimer = null;
        clicks = null;
        const measure = element && startMeasurement(context, element);
        api.play();
        window.setTimeout(() => {
          measure?.();
          void context.close();
        }, 600);
      },
      Math.max(0, end - context.currentTime - delay) * 1000
    );
  }

  /** Misst, wie spaet der Ton nach dem Start kommt, damit der naechste Vorzaehler genau anschliesst. */
  function startMeasurement(context: AudioContext, element: HTMLMediaElement) {
    const startedAt = context.currentTime;
    const from = element.currentTime;
    const rate = player.speed;
    return () => {
      const played = (element.currentTime - from) / rate;
      if (element.paused || rate !== player.speed || played <= 0) return;
      const delay = context.currentTime - startedAt - played - shifter.delay(element);
      if (delay > -0.1 && delay < 0.4) startDelaySec = delay;
    };
  }

  /** Zeit in der Aufnahme (ms) und Stelle in den Noten (Ticks) an den Abgleichpunkten. */
  let syncPoints: { ms: number; tick: number }[] = [];
  function readSyncPoints() {
    if (!score) return;
    const { MidiFileGenerator } = alphaTab.midi;
    // Ohne Abgleichpunkte laeuft die Aufnahme im notierten Tempo.
    const points = MidiFileGenerator.generateSyncPoints(score);
    syncPoints = (points.length > 1 ? points : MidiFileGenerator.generateSyncPoints(score, true)).map((p) => ({
      ms: p.syncTime,
      tick: p.synthTick,
    }));
  }
  function interpolate(value: number, from: "ms" | "tick", to: "ms" | "tick") {
    const last = syncPoints.length - 1;
    if (last < 1) return 0;
    const index = syncPoints.findIndex((p, i) => i > 0 && p[from] >= value);
    const b = syncPoints[index < 0 ? last : index];
    const a = syncPoints[(index < 0 ? last : index) - 1];
    const span = b[from] - a[from];
    return Math.max(0, a[to] + (span > 0 ? (value - a[from]) / span : 0) * (b[to] - a[to]));
  }

  function applyAudioVolume() {
    // Bei der eigenen Aufnahme regelt mediaVolume nur diese, die Klaenge bleiben gleich laut.
    api.masterVolume = source === "synth" || output ? 1 : player.audioVolume;
    if (output) api.mediaVolume = player.audioVolume;
  }

  function restorePlayer() {
    api.playbackSpeed = player.speed;
    api.isLooping = player.loop && !player.countIn;
    applyAudioVolume();
    api.metronomeVolume = synthActive() && player.metronome ? CLICK_VOLUME : 0;
    api.countInVolume = player.countIn && !ownCountIn() ? CLICK_VOLUME : 0;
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
    const element = source === "synth" || output ? undefined : audioElement();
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
    const kind = mode() === "synth" ? "synth" : recordingKind();
    if (kind !== playerKind) fontLoaded = false;
    playerKind = kind;
    api.settings.player.playerMode = MODES[recordingKind()][mode()];
    api.updateSettings();
    if (kind === "media") connectOutput();
    if (synthActive() && soundFont && !fontLoaded) loadFont(soundFont);
    // Ohne neuen Player und ohne Klangpaket meldet sich alphaTab nicht noch einmal.
    else if (api.isReadyForPlayback) finishSwitch();
  }

  /** Der Anschluss gehoert zum Player und ist nach jedem Wechsel neu zu setzen. */
  function connectOutput() {
    const target = api.player?.output as AlphaTabModule.synth.IExternalMediaSynthOutput | undefined;
    if (target && output) target.handler = output.handler;
  }

  function reportMediaTime(ms: number) {
    if (playerKind !== "media") return;
    (api.player?.output as AlphaTabModule.synth.IExternalMediaSynthOutput | undefined)?.updatePosition(ms);
  }

  function attachMedia(media: HTMLMediaElement | null) {
    output?.destroy();
    output =
      media &&
      createMediaOutput(media, {
        onTime: reportMediaTime,
        onPause: () => {
          if (playerKind === "media" && api.playerState === alphaTab.synth.PlayerState.Playing) api.pause();
        },
        onEnded: () => {
          // Die Aufnahme endet vor dem letzten Takt der Noten.
          if (playerKind !== "media" || api.playerState !== alphaTab.synth.PlayerState.Playing) return;
          events.onPassFinished();
          api.pause();
          api.tickPosition = applyRange();
          if (player.loop) play();
        },
        onError: (error) => events.onError(error),
      });
  }

  function applyPoints(points: SyncPoints | null) {
    score?.applyFlatSyncPoints(points ? flatSyncPoints(playedBars(), points) : filePoints);
    api.updateSyncPoints();
    readSyncPoints();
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
    applyColors(alphaTab, api, display.dark);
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
      filePoints = score.exportFlatSyncPoints();
      if (hasAudio) readSyncPoints();
      source = hasAudio ? "audio" : "synth";
      applyDisplay();
      applySource();
      api.renderScore(score, [current]);
      const info: ScoreInfo = {
        title: score.title.trim(),
        artist: score.artist.trim(),
        header: describeHeader(score),
        tracks: score.tracks.map(describe),
        barNumbers: barNumbers(score),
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
    setRecording(next, nextSource) {
      suspend();
      attachMedia(next?.media ?? null);
      source = nextSource;
      applyPoints(next?.points ?? null);
      applySource();
    },
    updateSync(points) {
      const media = output?.media;
      if (!media) return;
      const { currentTime, paused } = media;
      applyPoints(points);
      // Im Stand wuerde alphaTab die Aufnahme verschieben, hier sollen sich die Noten bewegen.
      if (paused) {
        media.currentTime = currentTime;
        reportMediaTime(currentTime * 1000);
      }
    },
    playedBars,
    barBoxes() {
      return (api.boundsLookup?.staffSystems ?? []).flatMap((system) =>
        system.bars.map((bar) => ({ index: bar.index, x: bar.realBounds.x, y: bar.lineAlignedBounds.y }))
      );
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
      if (!score) return null;
      return {
        // Kopie, weil das Entpacken die Daten uebernimmt.
        bytes: () => (output || !bytes ? null : (bytes.slice().buffer as ArrayBuffer)),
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
      if (source !== "synth") applyAudioVolume();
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
      output?.destroy();
      shifter.destroy();
      api.destroy();
    },
  };
}
