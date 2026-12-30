import path from "path";

/** Typen, die der Browser gefahrlos selbst anzeigen oder abspielen darf. */
const INLINE_TYPES: Record<string, string> = {
  ".pdf": "application/pdf",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".mp3": "audio/mpeg",
  ".wav": "audio/wav",
  ".ogg": "audio/ogg",
  ".m4a": "audio/mp4",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".txt": "text/plain; charset=utf-8",
};

/**
 * Kopfzeilen fuer hochgeladene Dateien. Der Typ richtet sich nach der Endung, unter
 * der die Datei gespeichert ist, nie nach der Angabe beim Hochladen: Als HTML oder
 * XML ausgeliefert koennte eine Datei sonst Skripte mit der Anmeldung der
 * betrachtenden Person ausfuehren. Alles Uebrige wird nur heruntergeladen.
 */
export function uploadedFileHeaders(storageKey: string, filename: string): Record<string, string> {
  const type = INLINE_TYPES[path.extname(storageKey).toLowerCase()];
  return {
    "Content-Type": type ?? "application/octet-stream",
    "Content-Disposition": `${type ? "inline" : "attachment"}; filename="${encodeURIComponent(filename)}"`,
    "X-Content-Type-Options": "nosniff",
  };
}
