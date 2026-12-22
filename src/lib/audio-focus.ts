/**
 * Metronom und Audio-Player sollen nicht gleichzeitig laufen: Wer startet, haelt
 * den jeweils anderen an. Eingebettete Player (YouTube, Spotify) laufen in
 * fremden iframes und lassen sich so nicht steuern.
 */
const METRONOME_START = "bandplaner:metronome-start";
const PLAYER_START = "bandplaner:player-start";

export function announceMetronomeStart() {
  document.querySelectorAll("audio").forEach((el) => el.pause());
  window.dispatchEvent(new Event(METRONOME_START));
}

/** Vom Uebungsmodus aufzurufen - er spielt ueber Web Audio, ohne <audio>-Element. */
export function announcePlayerStart() {
  window.dispatchEvent(new Event(PLAYER_START));
}

export function onMetronomeStart(callback: () => void) {
  window.addEventListener(METRONOME_START, callback);
  return () => window.removeEventListener(METRONOME_START, callback);
}

export function onPlayerStart(callback: () => void) {
  window.addEventListener(PLAYER_START, callback);
  // "play" steigt nicht auf, ist in der Capture-Phase aber am Dokument sichtbar.
  document.addEventListener("play", callback, true);
  return () => {
    window.removeEventListener(PLAYER_START, callback);
    document.removeEventListener("play", callback, true);
  };
}
