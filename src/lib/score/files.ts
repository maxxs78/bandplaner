/** Dateiendungen, die die Notenseite oeffnen kann. */
export const SCORE_EXTENSIONS = ["gp", "gp3", "gp4", "gp5", "gpx", "musicxml", "mxl", "xml", "capx"];

export function isScoreFile(filename: string) {
  return SCORE_EXTENSIONS.includes(filename.split(".").pop()?.toLowerCase() ?? "");
}

/** Adresse der Notenseite. `from`: "files" oder die ID einer Setliste, damit "Zurueck" dorthin fuehrt. */
export function scoreHref(bandId: string, songId: string, fileId: string, from?: string) {
  const href = `/bands/${bandId}/songs/${songId}/score/${fileId}`;
  return from ? `${href}?from=${encodeURIComponent(from)}` : href;
}
