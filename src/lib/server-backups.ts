import { mkdir, readdir, stat, unlink, writeFile } from "fs/promises";
import { createWriteStream } from "fs";
import { pipeline } from "stream/promises";
import { Readable } from "stream";
import path from "path";

/**
 * Ablage fuer Backups, die die Server-Administration auf dem Server erzeugt:
 * automatische Sicherungen vor dem Loeschen einer Band, Server-Komplettbackups
 * und die Sicherung vor einem Server-Restore. Liegt in storage/ (persistentes
 * Volume), nie unter public/ - ausgeliefert wird nur ueber eine Route mit
 * Server-Admin-Pruefung.
 */
export const SERVER_BACKUP_DIR = path.join(process.cwd(), "storage", "backups");

/** Hier wird ein vorgemerktes Server-Restore abgelegt (siehe scripts/apply-pending-restore.mjs). */
export const PENDING_RESTORE_DIR = path.join(process.cwd(), "storage", "pending-restore");
export const PENDING_RESTORE_ZIP = path.join(PENDING_RESTORE_DIR, "restore.zip");
export const PENDING_RESTORE_INFO = path.join(PENDING_RESTORE_DIR, "pending.json");
export const LAST_RESTORE_INFO = path.join(SERVER_BACKUP_DIR, "last-restore.json");

const BACKUP_NAME_PATTERN = /^[a-z0-9][a-z0-9._-]*\.zip$/i;

export type StoredBackupKind = "band" | "server" | "pre-restore";

export type StoredBackup = {
  name: string;
  kind: StoredBackupKind;
  size: number;
  createdAt: Date;
};

export function backupKindFromName(name: string): StoredBackupKind {
  if (name.startsWith("server-")) return "server";
  if (name.startsWith("pre-restore-")) return "pre-restore";
  return "band";
}

/**
 * Loest einen Backup-Dateinamen sicher auf: nur einfache Namen aus der
 * Ablage, keine Pfadbestandteile (kein Path Traversal). null, wenn ungueltig.
 */
export function resolveBackupPath(name: string): string | null {
  if (!BACKUP_NAME_PATTERN.test(name) || name !== path.basename(name)) return null;
  return path.join(SERVER_BACKUP_DIR, name);
}

export async function listStoredBackups(): Promise<StoredBackup[]> {
  await mkdir(SERVER_BACKUP_DIR, { recursive: true });
  const entries = await readdir(SERVER_BACKUP_DIR, { withFileTypes: true });
  const backups: StoredBackup[] = [];
  for (const entry of entries) {
    if (!entry.isFile() || !BACKUP_NAME_PATTERN.test(entry.name)) continue;
    const info = await stat(path.join(SERVER_BACKUP_DIR, entry.name));
    backups.push({
      name: entry.name,
      kind: backupKindFromName(entry.name),
      size: info.size,
      createdAt: info.mtime,
    });
  }
  return backups.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
}

export async function deleteStoredBackup(name: string): Promise<boolean> {
  const filePath = resolveBackupPath(name);
  if (!filePath) return false;
  try {
    await unlink(filePath);
    return true;
  } catch {
    return false;
  }
}

/** Zeitstempel fuer Dateinamen, z. B. 2026-12-06_10-15-30. */
export function backupTimestamp(date = new Date()) {
  return date.toISOString().slice(0, 19).replace("T", "_").replace(/:/g, "-");
}

/**
 * Schreibt einen Web-ReadableStream vollstaendig in die Ablage und prueft,
 * dass dabei eine nicht-leere Datei entstanden ist. Wirft bei Fehlern und
 * raeumt die halbe Datei dann wieder weg.
 */
export async function writeStreamToBackup(
  name: string,
  stream: ReadableStream<Uint8Array>
): Promise<{ path: string; size: number }> {
  const filePath = resolveBackupPath(name);
  if (!filePath) throw new Error(`Ungültiger Backup-Name: ${name}`);
  await mkdir(SERVER_BACKUP_DIR, { recursive: true });
  try {
    await pipeline(Readable.fromWeb(stream as import("stream/web").ReadableStream), createWriteStream(filePath));
    const { size } = await stat(filePath);
    if (size === 0) throw new Error("Backup-Datei ist leer.");
    return { path: filePath, size };
  } catch (err) {
    await unlink(filePath).catch(() => {});
    throw err;
  }
}

export async function writeJson(filePath: string, data: unknown) {
  await mkdir(path.dirname(filePath), { recursive: true });
  await writeFile(filePath, JSON.stringify(data, null, 2));
}
