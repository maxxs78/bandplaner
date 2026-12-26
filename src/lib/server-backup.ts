import { copyFile, mkdir, readFile, rm, stat } from "fs/promises";

import {
  createServerBackupZip,
  resolveDatabasePath,
  validateServerBackupZip,
  type ServerBackupManifest,
} from "../../scripts/server-backup-core.mjs";
import {
  LAST_RESTORE_INFO,
  PENDING_RESTORE_DIR,
  PENDING_RESTORE_INFO,
  PENDING_RESTORE_ZIP,

  backupTimestamp,
  resolveBackupPath,
  writeJson,
} from "@/lib/server-backups";
import { BACKUP_STAGING_ROOT } from "@/lib/band-backup-shared";
import packageJson from "../../package.json";

const ROOT = process.cwd();

export type PendingRestore = {
  source: string;
  requestedBy: string;
  requestedAt: string;
  backupCreatedAt: string;
  appVersion: string | null;
};

export type LastRestore = {
  status: "ok" | "error";
  source: string | null;
  requestedBy?: string | null;
  error?: string;
  safetyBackup: string | null;
  partiallyApplied?: boolean;
  backupCreatedAt?: string;
  finishedAt: string;
};

/** Erstellt ein vollstaendiges Server-Backup in der Backup-Ablage. */
export async function createServerBackup(createdByEmail: string) {
  const name = `server-${backupTimestamp()}.zip`;
  const outPath = resolveBackupPath(name);
  if (!outPath) throw new Error("Ungültiger Backup-Name.");
  const result = await createServerBackupZip({
    root: ROOT,
    dbPath: resolveDatabasePath(ROOT),
    outPath,
    tmpDir: BACKUP_STAGING_ROOT,
    meta: { appVersion: packageJson.version, createdBy: createdByEmail },
  });
  return { name, ...result };
}

/**
 * Merkt ein Server-Backup fuer das Einspielen beim naechsten Start vor
 * (siehe scripts/apply-pending-restore.mjs). zipPath wird vorher geprueft;
 * bei moveSource wird die Datei verschoben (Upload), sonst kopiert (Ablage).
 */
export async function scheduleServerRestore(options: {
  zipPath: string;
  source: string;
  requestedBy: string;
  moveSource: boolean;
}): Promise<ServerBackupManifest> {
  const manifest = await validateServerBackupZip(options.zipPath);

  await rm(PENDING_RESTORE_DIR, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  await mkdir(PENDING_RESTORE_DIR, { recursive: true });
  await copyFile(options.zipPath, PENDING_RESTORE_ZIP);
  if (options.moveSource) await rm(options.zipPath, { force: true });

  const info: PendingRestore = {
    source: options.source,
    requestedBy: options.requestedBy,
    requestedAt: new Date().toISOString(),
    backupCreatedAt: manifest.createdAt,
    appVersion: manifest.appVersion ?? null,
  };
  await writeJson(PENDING_RESTORE_INFO, info);
  return manifest;
}

export async function getPendingRestore(): Promise<PendingRestore | null> {
  try {
    await stat(PENDING_RESTORE_ZIP);
  } catch {
    return null;
  }
  try {
    return JSON.parse(await readFile(PENDING_RESTORE_INFO, "utf8")) as PendingRestore;
  } catch {
    return {
      source: "restore.zip",
      requestedBy: "?",
      requestedAt: "",
      backupCreatedAt: "",
      appVersion: null,
    };
  }
}

export async function cancelPendingRestore() {
  await rm(PENDING_RESTORE_DIR, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}

export async function getLastRestore(): Promise<LastRestore | null> {
  try {
    return JSON.parse(await readFile(LAST_RESTORE_INFO, "utf8")) as LastRestore;
  } catch {
    return null;
  }
}

export async function dismissLastRestore() {
  await rm(LAST_RESTORE_INFO, { force: true });
}


/** Prueft ein Server-Backup-Archiv (Format, Datenbank, erlaubte Eintraege); wirft bei Fehlern. */
export function validateServerBackup(zipPath: string) {
  return validateServerBackupZip(zipPath);
}
