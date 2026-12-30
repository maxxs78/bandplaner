/**
 * Eigene Schnittstelle fuer Notenbild und Wiedergabe. Notenseite, Metronom und
 * Buehne sprechen nur diese an, nie die Notenbibliothek selbst - so bleibt ein
 * Wechsel der Bibliothek moeglich (Umsetzungsplan-Noten-und-Stems.md, 5.1).
 */
import type { PlayedBar, SyncPoints } from "@/lib/score/sync";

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

export type ScoreHeaderKind = "title" | "subtitle" | "artist" | "album" | "words" | "music";
/** Angabe ueber den Noten, schon fertig formuliert (z. B. "Music by ..."). */
export type ScoreHeaderLine = { kind: ScoreHeaderKind; text: string; align: "left" | "center" | "right" };

export type ScoreInfo = {
  title: string;
  artist: string;
  /** Zeichnet die Seite selbst, das Notenbild enthaelt sie nicht. */
  header: ScoreHeaderLine[];
  tracks: ScoreTrack[];
  /** Taktnummern wie im Notenblatt; ein Auftakt zaehlt nicht mit. */
  barNumbers: string[];
  /** In der Datei steckt eine Originalaufnahme. */
  hasAudio: boolean;
};

export type ScoreView = "tabs" | "both" | "notes";
export type ScoreLayout = "page" | "horizontal";
/** Tonquelle: Aufnahme (aus der Datei oder eigene), kuenstliche Klaenge oder beides. */
export type ScoreSource = "audio" | "both" | "synth";

/** dark: helle Noten fuer dunklen Grund; den Grund selbst zeichnet die Seite. */
export type ScoreDisplay = { view: ScoreView; layout: ScoreLayout; zoom: number; dark: boolean };

export type ScorePosition = { timeMs: number; endMs: number; tick: number; endTick: number };

/** Bereich in Takten, beide ab 1 gezaehlt und einschliesslich. */
export type ScoreBarRange = { from: number; to: number };

/** Die gewaehlte Aufnahme; Zeiten in Sekunden der Aufnahme. */
export type ScoreRecording = {
  /** Audiodaten der Aufnahme aus der Notendatei, null bei einer eigenen. */
  bytes(): ArrayBuffer | null;
  position(): number;
  seek(time: number): void;
  /** Takt an dieser Stelle, ab 1 gezaehlt. */
  barAt(time: number): number;
  timesOf(range: ScoreBarRange): { start: number; end: number } | null;
};

export type ScoreEvents = {
  /** Wiedergabe moeglich bzw. (nach Wechsel der Tonquelle) gerade nicht. */
  onReady: (ready: boolean) => void;
  onPlaying: (playing: boolean) => void;
  onPosition: (position: ScorePosition) => void;
  /** Im Notenbild wurden Takte markiert, null = Markierung aufgehoben. */
  onRange: (range: ScoreBarRange | null) => void;
  /** Ein Durchlauf (Stueck oder Schleife) ist zu Ende. */
  onPassFinished: () => void;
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
  /**
   * Eigene Aufnahme, zu der die Noten mitlaufen; null = die aus der Notendatei.
   * Das Element muss in der Seite stehen und darf nicht erneut verwendet werden.
   */
  setRecording(recording: { media: HTMLMediaElement; points: SyncPoints } | null, source: ScoreSource): void;
  /** Geaenderte Sync-Punkte der eigenen Aufnahme; sie laeuft dabei weiter. */
  updateSync(points: SyncPoints): void;
  /** Takte in gespielter Reihenfolge. */
  playedBars(): PlayedBar[];
  /** Linke obere Ecke der gezeichneten Takte in Pixeln des Notenbilds. */
  barBoxes(): { index: number; x: number; y: number }[];
  playPause(): void;
  /** Springt an den Anfang des Stuecks bzw. der Schleife und spielt gegebenenfalls weiter. */
  toStart(): void;
  stop(): void;
  seek(tick: number): void;
  setSpeed(factor: number): void;
  /**
   * Verschiebt die Tonhoehe in Halbtoenen; Schlagzeug bleibt, das Notenbild auch.
   * Fuer die Originalaufnahme nur, wenn canShiftAudio wahr ist. Wirft, wenn es scheitert.
   */
  setPitch(semitones: number): Promise<void>;
  readonly canShiftAudio: boolean;
  /** Braucht auch bei reiner Originalaufnahme ein Klangpaket (setSoundFont). */
  setMetronome(on: boolean): void;
  /** Vorzaehler: beim Start und vor jedem Schleifendurchlauf. */
  setCountIn(on: boolean): void;
  setLoop(on: boolean): void;
  /** Bereich fuer die Schleife, null = das ganze Stueck. */
  setRange(range: ScoreBarRange | null): void;
  /** Lautstaerke der Aufnahme, 0 bis 1. */
  setAudioVolume(volume: number): void;
  /** Zugriff auf die jeweils gewaehlte Aufnahme; null, solange keine Datei geladen ist. */
  recording(): ScoreRecording | null;
  setTrackVolume(index: number, volume: number): void;
  setTrackMute(index: number, on: boolean): void;
  setTrackSolo(index: number, on: boolean): void;
  destroy(): void;
}
