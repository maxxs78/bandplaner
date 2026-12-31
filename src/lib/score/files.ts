/** Dateiendungen, die der Uebungsmodus als Noten oeffnen kann. */
export const SCORE_EXTENSIONS = ["gp", "gp3", "gp4", "gp5", "gpx", "musicxml", "mxl", "xml", "capx"];

export function isScoreFile(filename: string) {
  return SCORE_EXTENSIONS.includes(filename.split(".").pop()?.toLowerCase() ?? "");
}

/** Adresse des Uebungsmodus zu einer Audio- oder Notendatei. `from`: "files" oder die ID einer Setliste, damit "Zurueck" dorthin fuehrt. */
export function practiceHref(bandId: string, songId: string, fileId: string, from?: string) {
  const href = `/bands/${bandId}/songs/${songId}/practice/${fileId}`;
  return from ? `${href}?from=${encodeURIComponent(from)}` : href;
}

/** Notenseite, die zu diesen Noten eine synchronisierte Aufnahme abspielt. */
export function recordingHref(bandId: string, songId: string, scoreFileId: string, recordingId: string, from?: string) {
  const href = practiceHref(bandId, songId, scoreFileId, from);
  return `${href}${from ? "&" : "?"}recording=${recordingId}`;
}

/** Notenseite, die eine Aufnahme mit diesen Noten synchronisiert. */
export function syncHref(bandId: string, songId: string, scoreFileId: string, recordingId: string, from?: string) {
  const href = practiceHref(bandId, songId, scoreFileId, from);
  return `${href}${from ? "&" : "?"}sync=${recordingId}`;
}
