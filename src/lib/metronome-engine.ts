import type { BeatLevel, ClickBeatUnit } from "@/lib/metronome";
import { drumKey, type DrumKit } from "@/lib/score/stage-score";
import { announcementCues, type AnnouncementClips, type AnnouncementCue } from "@/lib/score/announcement-cues";
import { countInBeats, timelineBeats, type ScoreTimeline, type TimelineBeat } from "@/lib/score/timeline";

export const CLICK_SOUNDS = ["click", "beep", "wood"] as const;
export type ClickSound = (typeof CLICK_SOUNDS)[number];

/** Womit das Metronom den Takt vorgibt, wenn am Song eine Notendatei liegt. */
export const DRUM_MODES = ["click", "drums", "drumsOnly", "both"] as const;
export type DrumMode = (typeof DRUM_MODES)[number];

/** Ablauf aus einer Notendatei: Taktarten, Wiederholungen und Schlagzeug kommen von dort. */
export type ScorePlayback = {
  timeline: ScoreTimeline;
  /** null, solange die Klaenge noch entstehen - bis dahin klingt der Klick. */
  kit: DrumKit | null;
  mode: DrumMode;
  drumVolume: number;
  /** Laenge einer Zaehlzeit in Vierteln (rechnet bpm auf das Tempo der Datei um). */
  beatQuarters: number;
  /** Ansage des naechsten Songteils; null = aus oder noch nicht bereit. */
  announcements: AnnouncementClips | null;
  announcementVolume: number;
};

export type MetronomeConfig = {
  bpm: number;
  pattern: BeatLevel[];
  subdivision: number;
  sound: ClickSound;
  /** Lautstaerken 0-1. */
  accentVolume: number;
  normalVolume: number;
  subVolume: number;
  beatUnit?: ClickBeatUnit;
  score?: ScorePlayback | null;
};

/** Zaehlzeit fuer die Anzeige, 0-basiert; id ist je Start fortlaufend. bar: Stelle im Ablauf der Notendatei. */
export type VisibleBeat = {
  id: number;
  beat: number;
  countIn: boolean;
  bar?: number;
  /** Zaehlzeiten und Betonung dieses Takts, wenn sie aus der Notendatei stammen. */
  beats?: number;
  level?: BeatLevel;
};

type ScheduledBeat = VisibleBeat & { time: number };

const TICK_MS = 25;
const LOOKAHEAD_SEC = 0.15;
// Verdeckte Tabs duerfen Timer auf einen Lauf je Sekunde drosseln.
const HIDDEN_LOOKAHEAD_SEC = 1.3;
const START_DELAY_SEC = 0.1;
/** So viel spaeter darf ein Name noch beginnen, wenn ein Tempowechsel ihn vorverlegt hat. */
const LATE_CUE_SEC = 0.15;
/** Geschlossene, getretene und offene Hi-Hat beenden einander. */
const HI_HAT_KEYS = new Set([42, 44, 46]);

/**
 * Metronom ohne Oberflaeche. Die Klicks werden auf der Audio-Uhr vorausgeplant;
 * der Timer fuellt nur den Vorrat auf, seine Ungenauigkeit ist daher nicht
 * hoerbar. Die Anzeige liest ueber currentBeat() dieselbe Uhr.
 *
 * Aenderungen an der Konfiguration gelten ab der naechsten noch nicht
 * geplanten Zaehlzeit - eine begonnene wird mit ihrem Tempo zu Ende gespielt.
 */
export class MetronomeEngine {
  private context: AudioContext | null = null;
  private output: GainNode | null = null;
  private timer: number | null = null;
  private config: MetronomeConfig;
  private nextBeatTime = 0;
  private beatIndex = 0;
  private nextId = 0;
  private countInLeft = 0;
  private countInTotal = 0;
  private scheduled: ScheduledBeat[] = [];
  private visible: VisibleBeat | null = null;
  // Nur mit Notendatei: Der beim Start geltende Ablauf bleibt bis zum Stopp.
  private timeline: ScoreTimeline | null = null;
  private beats: TimelineBeat[] = [];
  private countIn: { time: number; beat: number }[] = [];
  /** Bis hierhin ist geplant: Stelle im Song (Sekunden beim notierten Tempo) und Zeit auf der Audio-Uhr. */
  private songTime = 0;
  private audioTime = 0;
  /** Ab wann auf der Audio-Uhr welche Stelle in welchem Tempo laeuft. */
  private segments: { audioTime: number; songTime: number; speed: number }[] = [];
  private drumOutput: GainNode | null = null;
  private voiceOutput: GainNode | null = null;
  private cues: { clips: AnnouncementClips; speed: number; list: AnnouncementCue[] } | null = null;
  private announced = new Set<string>();
  private voice: GainNode | null = null;
  private openHat: { source: AudioBufferSourceNode; gain: GainNode } | null = null;
  /** Zaehlt Starts/Stopps, damit ein Stopp waehrend resume() gewinnt. */
  private run = 0;

  constructor(
    config: MetronomeConfig,
    private readonly createContext: () => AudioContext = () => new AudioContext()
  ) {
    this.config = config;
  }

  setConfig(config: MetronomeConfig) {
    const { pattern, subdivision, beatUnit } = this.config;
    this.config = config;
    if (this.drumOutput && config.score) this.drumOutput.gain.value = config.score.drumVolume;
    if (this.voiceOutput && config.score) this.voiceOutput.gain.value = config.score.announcementVolume;
    if (pattern !== config.pattern || subdivision !== config.subdivision || beatUnit !== config.beatUnit) this.readBeats();
  }

  private readBeats() {
    this.beats = this.timeline ? timelineBeats(this.timeline, { ...this.config, beatUnit: this.config.beatUnit ?? null }) : [];
  }

  /**
   * Muss aus einer Nutzeraktion heraus aufgerufen werden (Autoplay-Sperre).
   * countIn: ein Takt, eine eigene Anzahl Zaehlzeiten (beats) oder zwei Takte; null = kein Vorzaehler.
   */
  async start(countIn: { beats: number | null; bars: 1 | 2 } | null = null) {
    this.stop();
    const run = this.run;
    const context = (this.context ??= this.createContext());
    if (context.state !== "running") await context.resume();
    if (run !== this.run) return;

    this.output = context.createGain();
    this.output.connect(context.destination);
    this.timeline = this.config.score?.timeline ?? null;
    this.beatIndex = 0;
    const barLength = this.config.pattern.length;
    this.countInTotal = !countIn ? 0 : countIn.bars === 2 ? 2 * barLength : countIn.beats || barLength;
    this.countInLeft = this.countInTotal;
    this.nextBeatTime = context.currentTime + START_DELAY_SEC;
    if (this.timeline) {
      this.drumOutput = context.createGain();
      this.drumOutput.gain.value = this.config.score!.drumVolume;
      this.drumOutput.connect(this.output);
      this.voiceOutput = context.createGain();
      this.voiceOutput.gain.value = this.config.score!.announcementVolume;
      this.voiceOutput.connect(this.output);
      this.cues = null;
      this.announced.clear();
      this.readBeats();
      this.countIn = countIn
        ? countInBeats(this.timeline, { beatUnit: this.config.beatUnit ?? null }, countIn.beats, countIn.bars)
        : [];
      this.songTime = this.countIn[0]?.time ?? 0;
      this.audioTime = this.nextBeatTime;
      this.segments = [];
    }
    this.fill();
    this.timer = window.setInterval(() => this.fill(), TICK_MS);
    document.addEventListener("visibilitychange", this.handleVisibility);
  }

  stop() {
    this.run += 1;
    if (this.timer !== null) window.clearInterval(this.timer);
    this.timer = null;
    document.removeEventListener("visibilitychange", this.handleVisibility);
    // Trennt auch die bereits vorausgeplanten Klicks vom Ausgang.
    this.output?.disconnect();
    this.output = null;
    this.drumOutput = null;
    this.voiceOutput = null;
    this.openHat = null;
    this.timeline = null;
    this.segments = [];
    this.scheduled = [];
    this.visible = null;
  }

  dispose() {
    this.stop();
    void this.context?.close();
    this.context = null;
  }

  /**
   * Zaehlzeit, die gerade zu hoeren ist (Ausgabeverzoegerung eingerechnet),
   * zusaetzlich um offsetSec verzoegert.
   */
  currentBeat(offsetSec = 0): VisibleBeat | null {
    const context = this.context;
    if (!context || this.timer === null) return null;
    const heard = context.currentTime - (context.outputLatency || 0) - offsetSec;
    while (this.scheduled.length > 0 && this.scheduled[0].time <= heard) {
      const next = this.scheduled.shift()!;
      this.visible = { id: next.id, beat: next.beat, countIn: next.countIn };
      if (next.bar !== undefined) Object.assign(this.visible, { bar: next.bar, beats: next.beats, level: next.level });
    }
    return this.visible;
  }

  /** Gerade zu hoerende Stelle im Song (Vorzaehler: negativ); null ohne Notendatei. */
  songPosition(offsetSec = 0): number | null {
    const context = this.context;
    if (!context || !this.timeline || this.segments.length === 0) return null;
    const heard = context.currentTime - (context.outputLatency || 0) - offsetSec;
    while (this.segments.length > 1 && this.segments[1].audioTime <= heard) this.segments.shift();
    const { audioTime, songTime, speed } = this.segments[0];
    return songTime + Math.max(0, heard - audioTime) * speed;
  }

  /** Das Stueck aus der Notendatei ist zu Ende. */
  finished(offsetSec = 0) {
    const position = this.songPosition(offsetSec);
    return position !== null && this.timeline !== null && position >= this.timeline.duration;
  }

  private readonly handleVisibility = () => {
    // Beim Verdecken sofort den groesseren Vorrat anlegen; bei der Rueckkehr
    // einen vom System angehaltenen Kontext wieder aufwecken.
    if (this.context && this.context.state !== "running") void this.context.resume().catch(() => {});
    this.fill();
  };

  private fill() {
    const context = this.context;
    if (!context || !this.output) return;
    const horizon =
      context.currentTime + (document.hidden ? HIDDEN_LOOKAHEAD_SEC : LOOKAHEAD_SEC);
    if (this.timeline) {
      this.fillScore(this.timeline, horizon, context.currentTime);
      return;
    }
    while (this.nextBeatTime < horizon) {
      const beatDuration = 60 / this.config.bpm;
      // Nach einer Unterbrechung Verpasstes ueberspringen statt nachholen.
      this.scheduleBeat(this.nextBeatTime, beatDuration, this.nextBeatTime >= context.currentTime);
      this.nextBeatTime += beatDuration;
    }
  }

  /** Plant alles, was bis horizon klingt; das Tempo gilt ab der ersten ungeplanten Stelle. */
  private fillScore(timeline: ScoreTimeline, horizon: number, now: number) {
    if (horizon <= this.audioTime) return;
    const { bpm, score, accentVolume, normalVolume, subVolume } = this.config;
    const speed = (bpm * (score?.beatQuarters ?? 1)) / timeline.tempo;
    const from = this.songTime;
    const to = from + (horizon - this.audioTime) * speed;
    const start = this.audioTime;
    const at = (time: number) => start + (time - from) / speed;
    // Nach einer Unterbrechung Verpasstes ueberspringen statt nachholen.
    const due = (time: number) => time >= from && time < to && at(time) >= now;
    if (this.segments.at(-1)?.speed !== speed) this.segments.push({ audioTime: start, songTime: from, speed });
    this.audioTime = horizon;
    this.songTime = to;

    for (const { time, beat } of this.countIn) {
      if (!due(time)) continue;
      this.playClick(at(time), beat === 0 ? 2 : 1, beat === 0 ? accentVolume : normalVolume);
      this.scheduled.push({ id: this.nextId++, time: at(time), beat, countIn: true });
    }

    for (const cue of this.cuesFor(timeline, speed)) {
      if (cue.time >= to || cue.time < from - LATE_CUE_SEC * speed || this.announced.has(cue.id)) continue;
      this.announced.add(cue.id);
      const when = at(Math.max(cue.time, from));
      if (when >= now) this.playVoice(when, cue.buffer);
    }

    const mode = score?.kit && timeline.drums.length > 0 ? score.mode : "click";
    if (mode !== "click") {
      for (let i = lowerBound(timeline.drums, from); i < timeline.drums.length && timeline.drums[i].time < to; i++) {
        const note = timeline.drums[i];
        const buffer = score?.kit?.get(drumKey(note));
        if (buffer && at(note.time) >= now) this.playDrum(at(note.time), note.key, buffer);
      }
    }

    // Unterteilungen reichen in die naechste Zaehlzeit hinein: eine davor beginnen.
    for (let i = Math.max(0, lowerBound(this.beats, from) - 1); i < this.beats.length && this.beats[i].time < to; i++) {
      const { time, beat, bar, level, subs } = this.beats[i];
      const audible = mode === "click" || mode === "both" || (mode === "drums" && !timeline.bars[bar].drums);
      if (due(time)) {
        if (audible && level > 0) this.playClick(at(time), level, level === 2 ? accentVolume : normalVolume);
        const beats = this.beatsInBar(i);
        this.scheduled.push({ id: this.nextId++, time: at(time), beat, countIn: false, bar, beats, level });
      }
      if (audible) for (const sub of subs) if (due(sub)) this.playClick(at(sub), 0, subVolume);
    }
  }

  /** Der Name muss vor dem Countdown fertig sein, sein Beginn haengt deshalb vom Tempo ab. */
  private cuesFor(timeline: ScoreTimeline, speed: number) {
    const clips = this.config.score?.announcements;
    if (!clips) return [];
    if (this.cues?.clips !== clips || this.cues.speed !== speed) {
      this.cues = { clips, speed, list: announcementCues(timeline, clips, speed, this.countIn[0]?.time ?? 0) };
    }
    return this.cues.list;
  }

  private playVoice(when: number, buffer: AudioBuffer) {
    if (!this.context || !this.voiceOutput) return;
    const source = this.context.createBufferSource();
    source.buffer = buffer;
    const gain = this.context.createGain();
    source.connect(gain);
    gain.connect(this.voiceOutput);
    source.start(when);
    // Nach einem Tempowechsel kann die vorige Ansage noch laufen: ausblenden statt ueberlagern.
    this.voice?.gain.setTargetAtTime(0, Math.max(when - 0.03, this.context.currentTime), 0.01);
    this.voice = gain;
  }

  private beatsInBar(index: number) {
    let last = index;
    while (this.beats[last + 1]?.bar === this.beats[index].bar) last++;
    return this.beats[last].beat + 1;
  }

  private playDrum(when: number, key: number, buffer: AudioBuffer) {
    const context = this.context;
    if (!context || !this.drumOutput) return;
    const source = context.createBufferSource();
    source.buffer = buffer;
    const gain = context.createGain();
    source.connect(gain);
    gain.connect(this.drumOutput);
    source.start(when);
    if (!HI_HAT_KEYS.has(key)) return;
    const previous = this.openHat;
    this.openHat = { source, gain };
    if (!previous) return;
    previous.gain.gain.setValueAtTime(1, when);
    previous.gain.gain.linearRampToValueAtTime(0, when + 0.02);
    previous.source.stop(when + 0.03);
  }

  private scheduleBeat(time: number, beatDuration: number, audible: boolean) {
    const { pattern, subdivision, accentVolume, normalVolume, subVolume } = this.config;

    if (this.countInLeft > 0) {
      const beat = this.countInTotal - this.countInLeft;
      this.countInLeft -= 1;
      if (!audible) return;
      const accent = beat % pattern.length === 0;
      this.playClick(time, accent ? 2 : 1, accent ? accentVolume : normalVolume);
      this.scheduled.push({ id: this.nextId++, time, beat, countIn: true });
      return;
    }

    const beat = this.beatIndex % pattern.length;
    this.beatIndex = beat + 1;
    if (!audible) return;
    const level = pattern[beat];
    if (level > 0) this.playClick(time, level, level === 2 ? accentVolume : normalVolume);
    for (let i = 1; i < subdivision; i++) {
      this.playClick(time + (i * beatDuration) / subdivision, 0, subVolume);
    }
    this.scheduled.push({ id: this.nextId++, time, beat, countIn: false });
  }

  /** level: 2 = betont, 1 = normal, 0 = Unterteilung. */
  private playClick(when: number, level: BeatLevel, volume: number) {
    const context = this.context;
    if (!context || !this.output || volume <= 0) return;
    const sound = SOUNDS[this.config.sound];
    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.type = sound.type;
    osc.frequency.setValueAtTime(sound.frequencies[level], when);
    const peak = Math.max(0.0002, volume * sound.gain);
    gain.gain.setValueAtTime(0.0001, when);
    gain.gain.exponentialRampToValueAtTime(peak, when + 0.001);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + sound.decay);
    osc.connect(gain);
    gain.connect(this.output);
    osc.start(when);
    osc.stop(when + sound.decay + 0.01);
  }
}

/** Erster Eintrag, der nicht vor time liegt. */
function lowerBound(list: { time: number }[], time: number) {
  let low = 0;
  let high = list.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (list[middle].time < time) low = middle + 1;
    else high = middle;
  }
  return low;
}

const SOUNDS: Record<
  ClickSound,
  { type: OscillatorType; frequencies: Record<BeatLevel, number>; decay: number; gain: number }
> = {
  // Gleicher Klang wie die Klick-Spur im Uebungsmodus.
  click: { type: "square", frequencies: { 2: 1600, 1: 1040, 0: 780 }, decay: 0.05, gain: 0.5 },
  beep: { type: "sine", frequencies: { 2: 1320, 1: 880, 0: 660 }, decay: 0.12, gain: 0.8 },
  wood: { type: "triangle", frequencies: { 2: 2400, 1: 1800, 0: 1350 }, decay: 0.025, gain: 1 },
};
