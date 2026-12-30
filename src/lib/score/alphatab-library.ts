import type * as AlphaTabModule from "@coderline/alphatab";

/**
 * Laedt alphaTab 1.10.0 (MPL-2.0) unveraendert aus public/vendor/alphatab
 * (scripts/copy-browser-packages.mjs) statt mitgebuendelt: Die Bibliothek
 * startet daraus auch ihre Worker und den AudioWorklet.
 *
 * Das alphaTab-Logo im Notenbild muss sichtbar bleiben, also nicht verdecken,
 * abschneiden oder ausblenden: https://alphatab.net/docs/attribution
 */
export type AlphaTab = typeof AlphaTabModule;
export type Score = AlphaTabModule.model.Score;
export type Track = AlphaTabModule.model.Track;

const BASE_URL = "/vendor/alphatab/";
const SCRIPT_URL = `${BASE_URL}alphaTab.min.js`;

/** Klangpakete, die der Server selbst ausliefert. */
export const SOUND_PACKS = {
  simple: `${BASE_URL}soundfont/sonivox.sf3`,
  standard: `${BASE_URL}soundfont/default.sf3`,
  /** Nur vorhanden, wenn die Server-Administration es geladen hat (src/lib/sound-pack.ts). */
  high: "/api/sound-packs/high?v=1.3",
} as const;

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

export function loadLibrary(): Promise<AlphaTab> {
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

export const coreSettings = () => ({
  scriptFile: new URL(SCRIPT_URL, location.href).href,
  fontDirectory: `${BASE_URL}font/`,
});

// Schlagzeug, Gesang usw. haben keine Tabulatur.
export const hasTabs = (track: Track) => track.staves.some((s) => s.isStringed && !s.isPercussion);

export function applyColors(alphaTab: AlphaTab, api: AlphaTabModule.AlphaTabApi, dark: boolean) {
  const { resources } = api.settings.display;
  const colors = COLORS[dark ? "dark" : "light"];
  for (const key of Object.keys(colors) as (keyof typeof colors)[]) {
    resources[key] = alphaTab.model.Color.fromJson(colors[key])!;
  }
}

/**
 * alphaTab bricht die Kopfzeilen nicht um, auf schmalen Bildschirmen lagen sie
 * uebereinander. Die Seiten zeigen sie deshalb selbst an.
 */
export function hideHeader(alphaTab: AlphaTab, api: AlphaTabModule.AlphaTabApi) {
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
}
