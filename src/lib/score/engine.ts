/**
 * Eigene Schnittstelle fuer Notenbild und Wiedergabe. Notenseite, Metronom und
 * Buehne sprechen nur diese an, nie die Notenbibliothek selbst - so bleibt ein
 * Wechsel der Bibliothek moeglich (Umsetzungsplan-Noten-und-Stems.md, 5.1).
 */

export type ScoreTrackKind = "tabs" | "notes" | "percussion";

export type ScoreTrack = {
  index: number;
  name: string;
  kind: ScoreTrackKind;
  /** Stimmung von der tiefsten zur hoechsten Saite, z. B. "E A D G B E"; nur bei "tabs". */
  tuning: string | null;
  strings: number;
  capo: number;
};

export type ScoreInfo = {
  title: string;
  artist: string;
  tracks: ScoreTrack[];
  /** Anzahl der Takte im Notenbild. */
  bars: number;
  /** In der Datei steckt eine Originalaufnahme. */
  hasAudio: boolean;
};

export type ScoreView = "tabs" | "both" | "notes";
export type ScoreLayout = "page" | "horizontal";
/** Tonquelle: Originalaufnahme aus der Datei, kuenstliche Klaenge oder beides. */
export type ScoreSource = "audio" | "both" | "synth";

export type ScoreDisplay = { view: ScoreView; layout: ScoreLayout; zoom: number };

export type ScorePosition = { timeMs: number; endMs: number; tick: number; endTick: number };

/** Bereich in Takten, beide ab 1 gezaehlt und einschliesslich. */
export type ScoreBarRange = { from: number; to: number };

export type ScoreEvents = {
  /** Wiedergabe moeglich bzw. (nach Wechsel der Tonquelle) gerade nicht. */
  onReady: (ready: boolean) => void;
  onPlaying: (playing: boolean) => void;
  onPosition: (position: ScorePosition) => void;
  /** Im Notenbild wurden Takte markiert, null = Markierung aufgehoben. */
  onRange: (range: ScoreBarRange | null) => void;
  onRendered: () => void;
  onError: (error: unknown) => void;
};

export interface ScoreEngine {
  /** Liest die Datei und zeichnet die erste passende Spur. Wirft, wenn sie nicht lesbar ist. */
  load(bytes: Uint8Array, display: ScoreDisplay): { info: ScoreInfo; track: number };
  showTrack(index: number): void;
  setDisplay(display: ScoreDisplay): void;
  setSoundFont(bytes: Uint8Array): void;
  setSource(source: ScoreSource): void;
  playPause(): void;
  toStart(): void;
  seek(tick: number): void;
  setSpeed(factor: number): void;
  /**
   * Verschiebt die Tonhoehe in Halbtoenen; Schlagzeug bleibt, das Notenbild auch.
   * Fuer die Originalaufnahme nur, wenn canShiftAudio wahr ist. Wirft, wenn es scheitert.
   */
  setPitch(semitones: number): Promise<void>;
  readonly canShiftAudio: boolean;
  setMetronome(on: boolean): void;
  setCountIn(on: boolean): void;
  setLoop(on: boolean): void;
  /** Bereich fuer die Schleife, null = das ganze Stueck. */
  setRange(range: ScoreBarRange | null): void;
  /** Lautstaerke der Originalaufnahme, 0 bis 1. */
  setAudioVolume(volume: number): void;
  setTrackVolume(index: number, volume: number): void;
  setTrackMute(index: number, on: boolean): void;
  setTrackSolo(index: number, on: boolean): void;
  destroy(): void;
}
