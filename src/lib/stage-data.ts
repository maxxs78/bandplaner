import { pickStageFile } from "@/lib/score/stage-file";
import type { StemRole } from "@/lib/stem-roles";
import type { SongFile } from "@/generated/prisma/client";
import { computeSetlistNumbers, type SetlistItemKind } from "@/lib/setlist-items";

/**
 * Datenpaket der Buehnenseite. Einmal geladen, braucht die Seite keine Verbindung
 * mehr; Notendateien holt sie dafuer gleich nach dem Oeffnen. Die Versionsnummer ist fuer eine spaetere
 * Offline-Speicherung bzw. App gedacht, die aeltere Pakete erkennen muss.
 */
export const STAGE_PACKET_VERSION = 2;

export type StageStation = {
  id: string;
  /** Nummer wie in der Setlist; null = zaehlt nicht mit. */
  number: number | null;
  title: string;
  /** Abschnittstrenner unmittelbar davor (leerer Text = Trenner ohne Namen). */
  section: string | null;
  key: string | null;
  note: string | null;
  segueToNext: boolean;
  /** null bei manuellen Eintraegen (z. B. Pausen) und geloeschten Songs. */
  song: StageSong | null;
};

export type StageSong = {
  id: string;
  bpm: number | null;
  timeSignature: string | null;
  clickPattern: string | null;
  clickSubdivision: number | null;
  clickBeatUnit: string | null;
  countInBeats: number | null;
  /** Adresse der Notendatei fuer Schlagzeug und Notenband. */
  scoreUrl: string | null;
  /** Gespeicherte Spur der Person. */
  track: { name: string; index: number } | null;
};

export type StagePacket = {
  version: typeof STAGE_PACKET_VERSION;
  title: string;
  backHref: string;
  stations: StageStation[];
  /** Instrumente der Person, zur Vorbelegung ihrer Spur. */
  instruments: StemRole[];
};

/** Zusaetzlich zu laden, damit Schlagzeug und Notenband verfuegbar sind. */
export const stageSongInclude = (userId: string) => ({
  files: {
    where: { visibility: "BAND" as const },
    select: { id: true, filename: true, visibility: true, forStage: true, createdAt: true },
  },
  stageTracks: { where: { userId }, select: { trackName: true, trackIndex: true } },
});

type SongInput = Omit<StageSong, "scoreUrl" | "track"> & {
  title: string;
  key: string | null;
  playedKey: string | null;
  files: Pick<SongFile, "id" | "filename" | "visibility" | "forStage" | "createdAt">[];
  stageTracks: { trackName: string; trackIndex: number }[];
};

/** withScores: Noten gehoeren zum Medienplayer der Band. */
export function toStageSong(song: SongInput, withScores: boolean): StageSong {
  const file = withScores ? pickStageFile(song.files) : null;
  const [track] = song.stageTracks;
  return {
    id: song.id,
    bpm: song.bpm,
    timeSignature: song.timeSignature,
    clickPattern: song.clickPattern,
    clickSubdivision: song.clickSubdivision,
    clickBeatUnit: song.clickBeatUnit,
    countInBeats: song.countInBeats,
    scoreUrl: file && `/api/song-files/${file.id}`,
    track: track ? { name: track.trackName, index: track.trackIndex } : null,
  };
}

/** Songs und manuelle Eintraege werden Stationen, Kommentare und Trenner nicht. */
export function buildStations(
  items: {
    id: string;
    kind: SetlistItemKind;
    customTitle: string | null;
    excludeFromNumbering: boolean;
    segueToNext: boolean;
    song: SongInput | null;
    note: string | null;
  }[],
  withScores: boolean
): StageStation[] {
  const numbers = computeSetlistNumbers(items);
  const stations: StageStation[] = [];
  let section: string | null = null;
  items.forEach((item, index) => {
    if (item.kind === "SECTION") {
      section = item.customTitle ?? "";
      return;
    }
    if (item.kind === "COMMENT") return;
    // Wie in der Setlist-Ansicht gilt "ohne Pause" nur zum direkt folgenden Eintrag.
    const next = items[index + 1];
    stations.push({
      id: item.id,
      number: numbers[index],
      title: item.song?.title ?? item.customTitle ?? "",
      section,
      key: item.song ? (item.song.playedKey ?? item.song.key) : null,
      note: item.note?.trim() || null,
      segueToNext: item.segueToNext && (next?.kind === "SONG" || next?.kind === "CUSTOM"),
      song: item.song ? toStageSong(item.song, withScores) : null,
    });
    section = null;
  });
  return stations;
}

/**
 * Termin-Kontext einer Setlist: ausdruecklich gewaehlter Termin ("none" = ohne
 * Termin), sonst der naechste anstehende verknuepfte, sonst keiner.
 * Erwartet die Termine nach Beginn sortiert.
 */
export function resolveActiveEventId(
  events: { id: string; startsAt: Date }[],
  requested: string | undefined,
  now: Date
): string | null {
  if (requested === "none") return null;
  if (requested && events.some((e) => e.id === requested)) return requested;
  return events.find((e) => e.startsAt >= now)?.id ?? null;
}
