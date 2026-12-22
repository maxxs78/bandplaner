import { computeSetlistNumbers, type SetlistItemKind } from "@/lib/setlist-items";

/**
 * Datenpaket der Buehnenseite. In sich geschlossen: Einmal geladen, braucht die
 * Seite keine Verbindung mehr. Die Versionsnummer ist fuer eine spaetere
 * Offline-Speicherung bzw. App gedacht, die aeltere Pakete erkennen muss.
 */
export const STAGE_PACKET_VERSION = 1;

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
  bpm: number | null;
  timeSignature: string | null;
  clickPattern: string | null;
  clickSubdivision: number | null;
  clickBeatUnit: string | null;
  countInBeats: number | null;
};

export type StagePacket = {
  version: typeof STAGE_PACKET_VERSION;
  title: string;
  backHref: string;
  stations: StageStation[];
};

type SongInput = StageSong & { title: string; key: string | null; playedKey: string | null };

export function toStageSong(song: SongInput): StageSong {
  return {
    bpm: song.bpm,
    timeSignature: song.timeSignature,
    clickPattern: song.clickPattern,
    clickSubdivision: song.clickSubdivision,
    clickBeatUnit: song.clickBeatUnit,
    countInBeats: song.countInBeats,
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
  }[]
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
      song: item.song ? toStageSong(item.song) : null,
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
