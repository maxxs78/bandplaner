import type { BeatLevel } from "@/lib/metronome";

export const CLICK_SOUNDS = ["click", "beep", "wood"] as const;
export type ClickSound = (typeof CLICK_SOUNDS)[number];

export type MetronomeConfig = {
  bpm: number;
  pattern: BeatLevel[];
  subdivision: number;
  sound: ClickSound;
  /** Lautstaerken 0-1. */
  accentVolume: number;
  normalVolume: number;
  subVolume: number;
};

/** Zaehlzeit fuer die Anzeige, 0-basiert; id ist je Start fortlaufend. */
export type VisibleBeat = { id: number; beat: number; countIn: boolean };

type ScheduledBeat = VisibleBeat & { time: number };

const TICK_MS = 25;
const LOOKAHEAD_SEC = 0.15;
// Verdeckte Tabs duerfen Timer auf einen Lauf je Sekunde drosseln.
const HIDDEN_LOOKAHEAD_SEC = 1.3;
const START_DELAY_SEC = 0.1;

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
  /** Zaehlt Starts/Stopps, damit ein Stopp waehrend resume() gewinnt. */
  private run = 0;

  constructor(
    config: MetronomeConfig,
    private readonly createContext: () => AudioContext = () => new AudioContext()
  ) {
    this.config = config;
  }

  setConfig(config: MetronomeConfig) {
    this.config = config;
  }

  /** Muss aus einer Nutzeraktion heraus aufgerufen werden (Autoplay-Sperre). */
  async start(countInBeats = 0) {
    this.stop();
    const run = this.run;
    const context = (this.context ??= this.createContext());
    if (context.state !== "running") await context.resume();
    if (run !== this.run) return;

    this.output = context.createGain();
    this.output.connect(context.destination);
    this.beatIndex = 0;
    this.countInTotal = countInBeats;
    this.countInLeft = countInBeats;
    this.nextBeatTime = context.currentTime + START_DELAY_SEC;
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
      const { id, beat, countIn } = this.scheduled.shift()!;
      this.visible = { id, beat, countIn };
    }
    return this.visible;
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
    while (this.nextBeatTime < horizon) {
      const beatDuration = 60 / this.config.bpm;
      // Nach einer Unterbrechung Verpasstes ueberspringen statt nachholen.
      this.scheduleBeat(this.nextBeatTime, beatDuration, this.nextBeatTime >= context.currentTime);
      this.nextBeatTime += beatDuration;
    }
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

const SOUNDS: Record<
  ClickSound,
  { type: OscillatorType; frequencies: Record<BeatLevel, number>; decay: number; gain: number }
> = {
  // Gleicher Klang wie die Klick-Spur im Uebungsmodus.
  click: { type: "square", frequencies: { 2: 1600, 1: 1040, 0: 780 }, decay: 0.05, gain: 0.5 },
  beep: { type: "sine", frequencies: { 2: 1320, 1: 880, 0: 660 }, decay: 0.12, gain: 0.8 },
  wood: { type: "triangle", frequencies: { 2: 2400, 1: 1800, 0: 1350 }, decay: 0.025, gain: 1 },
};
