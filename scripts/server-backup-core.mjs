/**
 * Kern des Server-Komplettbackups - gemeinsam genutzt von der App (Backup
 * erstellen/pruefen, src/lib/server-backup.ts) und vom Startskript
 * scripts/apply-pending-restore.mjs (vorgemerktes Restore einspielen, laeuft
 * VOR "prisma migrate deploy", wenn die App noch nicht laeuft).
 *
 * Archiv-Aufbau:
 *   manifest.json            { format, formatVersion, appVersion, createdAt, ... }
 *   database.db              konsistenter SQLite-Snapshot (VACUUM INTO)
 *   storage/song-files/...   private Songdateien
 *   storage/band-files/...   private Banddateien
 *   storage/stems/...        getrennte Spuren zu Songdateien
 *   uploads/avatars|bands|songs/...   oeffentliche Bilder (public/uploads)
 *
 * Nicht enthalten: storage/backups (sonst enthielte jedes Backup alle
 * vorherigen), storage/sound-packs (jederzeit neu ladbar), storage/tmp-import,
 * storage/pending-restore und die .env
 * (AUTH_SECRET, SMTP-Zugangsdaten).
 */
import { createWriteStream } from "node:fs";
import { cp, mkdir, readdir, rm, stat, unlink } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { pipeline } from "node:stream/promises";
import { ZipArchive } from "archiver";
import yauzl from "yauzl";
import Database from "better-sqlite3";

export const SERVER_BACKUP_FORMAT = "bandplaner-server-backup";
export const SERVER_BACKUP_FORMAT_VERSION = 1;

/** Verzeichnisse mit Nutzdaten: [Archiv-Praefix, Pfad relativ zum App-Root]. */
export const DATA_DIRS = [
  ["storage/song-files", "storage/song-files"],
  ["storage/band-files", "storage/band-files"],
  ["storage/stems", "storage/stems"],
  ["uploads/avatars", "public/uploads/avatars"],
  ["uploads/bands", "public/uploads/bands"],
  ["uploads/songs", "public/uploads/songs"],
];

const MAX_ENTRIES = 500_000;
const MAX_UNCOMPRESSED = 50 * 1024 * 1024 * 1024; // 50 GB

/** Absoluter Pfad der SQLite-Datei aus DATABASE_URL ("file:./dev.db" -> <root>/dev.db). */
export function resolveDatabasePath(root, databaseUrl = process.env.DATABASE_URL ?? "file:./dev.db") {
  return path.resolve(root, databaseUrl.replace(/^file:/, ""));
}

async function exists(p) {
  try {
    await stat(p);
    return true;
  } catch {
    return false;
  }
}

/** Konsistenter Snapshot der (ggf. laufenden) Datenbank per VACUUM INTO. */
export function snapshotDatabase(dbPath, targetPath) {
  const db = new Database(dbPath, { readonly: true, fileMustExist: true });
  try {
    db.prepare("VACUUM INTO ?").run(targetPath);
  } finally {
    db.close();
  }
}

/** Liest die angewendeten Prisma-Migrationen (Name) aus einer DB-Datei. */
export function readAppliedMigrations(dbPath) {
  const db = new Database(dbPath, { readonly: true, fileMustExist: true });
  try {
    return db
      .prepare(
        "SELECT migration_name FROM _prisma_migrations WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL ORDER BY migration_name"
      )
      .all()
      .map((r) => r.migration_name);
  } finally {
    db.close();
  }
}

async function walkFiles(dir, rel = "") {
  const out = [];
  let entries;
  try {
    entries = await readdir(path.join(dir, rel), { withFileTypes: true });
  } catch {
    return out;
  }
  for (const entry of entries) {
    const childRel = rel ? `${rel}/${entry.name}` : entry.name;
    if (entry.isDirectory()) out.push(...(await walkFiles(dir, childRel)));
    else if (entry.isFile() && entry.name !== ".gitkeep") out.push(childRel);
  }
  return out;
}

/**
 * Schreibt ein vollstaendiges Server-Backup nach outPath. tmpDir nimmt den
 * DB-Snapshot kurzzeitig auf. Gibt Groesse und Kennzahlen zurueck.
 */
export async function createServerBackupZip({ root, dbPath, outPath, tmpDir, meta = {} }) {
  await mkdir(path.dirname(outPath), { recursive: true });
  await mkdir(tmpDir, { recursive: true });
  const snapshotPath = path.join(tmpDir, `db-snapshot-${randomUUID()}.db`);

  try {
    snapshotDatabase(dbPath, snapshotPath);
    const migrations = readAppliedMigrations(snapshotPath);

    const archive = new ZipArchive({ zlib: { level: 6 } });
    const output = createWriteStream(outPath);
    const done = pipeline(archive, output);

    let fileCount = 0;
    for (const [prefix, relDir] of DATA_DIRS) {
      const absDir = path.join(root, relDir);
      for (const rel of await walkFiles(absDir)) {
        archive.file(path.join(absDir, ...rel.split("/")), { name: `${prefix}/${rel}` });
        fileCount += 1;
      }
    }

    const manifest = {
      format: SERVER_BACKUP_FORMAT,
      formatVersion: SERVER_BACKUP_FORMAT_VERSION,
      createdAt: new Date().toISOString(),
      migrations,
      fileCount,
      ...meta,
    };
    archive.append(JSON.stringify(manifest, null, 2), { name: "manifest.json" });
    archive.file(snapshotPath, { name: "database.db" });

    await archive.finalize();
    await done;

    const { size } = await stat(outPath);
    if (size === 0) throw new Error("Backup-Datei ist leer.");
    return { size, fileCount, manifest };
  } catch (err) {
    await unlink(outPath).catch(() => {});
    throw err;
  } finally {
    await unlink(snapshotPath).catch(() => {});
  }
}

function isAllowedEntry(name) {
  if (name === "manifest.json" || name === "database.db") return true;
  if (name.includes("..") || name.startsWith("/") || name.includes("\\")) return false;
  return DATA_DIRS.some(([prefix]) => name.startsWith(`${prefix}/`));
}

/**
 * Prueft ein Server-Backup-Archiv, ohne etwas zu veraendern: gueltiges Zip,
 * manifest.json im richtigen Format, database.db vorhanden, nur erlaubte
 * Eintraege, Groessengrenzen. Gibt das Manifest zurueck, wirft sonst Error.
 */
export async function validateServerBackupZip(zipPath) {
  let zipfile;
  try {
    zipfile = await yauzl.openPromise(zipPath, { lazyEntries: true, autoClose: true });
  } catch {
    throw new Error("Datei ist keine gültige Zip-Datei.");
  }

  let manifestBuffer = null;
  let hasDatabase = false;
  let entries = 0;
  let total = 0;
  for await (const entry of zipfile.eachEntry()) {
    if (entry.fileName.endsWith("/")) continue;
    entries += 1;
    total += entry.uncompressedSize;
    if (entries > MAX_ENTRIES || total > MAX_UNCOMPRESSED) throw new Error("Archiv ist zu groß.");
    if (!isAllowedEntry(entry.fileName)) throw new Error(`Unerwarteter Eintrag im Archiv: ${entry.fileName}`);
    if (entry.fileName === "database.db") hasDatabase = true;
    if (entry.fileName === "manifest.json") {
      const stream = await zipfile.openReadStreamPromise(entry);
      const chunks = [];
      for await (const chunk of stream) chunks.push(chunk);
      manifestBuffer = Buffer.concat(chunks);
    }
  }

  if (!manifestBuffer) throw new Error("Archiv enthält keine manifest.json.");
  let manifest;
  try {
    manifest = JSON.parse(manifestBuffer.toString("utf-8"));
  } catch {
    throw new Error("manifest.json ist kein gültiges JSON.");
  }
  if (manifest.format !== SERVER_BACKUP_FORMAT) {
    throw new Error("Kein Server-Backup (für Band-Backups bitte „Band wiederherstellen“ verwenden).");
  }
  if (manifest.formatVersion > SERVER_BACKUP_FORMAT_VERSION) {
    throw new Error("Backup stammt aus einer neueren Bandplaner-Version.");
  }
  if (!hasDatabase) throw new Error("Archiv enthält keine Datenbank (database.db).");
  return manifest;
}

/** Entpackt ein (vorher validiertes) Server-Backup nach targetDir. */
export async function extractServerBackupZip(zipPath, targetDir) {
  await mkdir(targetDir, { recursive: true });
  const zipfile = await yauzl.openPromise(zipPath, { lazyEntries: true, autoClose: true });
  for await (const entry of zipfile.eachEntry()) {
    if (entry.fileName.endsWith("/") || !isAllowedEntry(entry.fileName)) continue;
    const dest = path.join(targetDir, ...entry.fileName.split("/"));
    if (!dest.startsWith(path.resolve(targetDir) + path.sep)) continue;
    await mkdir(path.dirname(dest), { recursive: true });
    await pipeline(await zipfile.openReadStreamPromise(entry), createWriteStream(dest));
  }
}

/** Leert ein Verzeichnis, ohne das Verzeichnis selbst zu entfernen (kann ein Volume-Mountpunkt sein). */
async function emptyDir(dir) {
  await mkdir(dir, { recursive: true });
  for (const entry of await readdir(dir)) {
    if (entry === ".gitkeep") continue;
    await rm(path.join(dir, entry), { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
}

/**
 * Ersetzt Datenbank und Nutzdaten durch den Inhalt eines entpackten Backups.
 * Darf nur laufen, wenn die App NICHT laeuft (siehe apply-pending-restore.mjs).
 */
export async function replaceServerData({ root, dbPath, extractedDir }) {
  for (const suffix of ["", "-wal", "-shm", "-journal"]) {
    await rm(`${dbPath}${suffix}`, { force: true });
  }
  await mkdir(path.dirname(dbPath), { recursive: true });
  await cp(path.join(extractedDir, "database.db"), dbPath);

  for (const [prefix, relDir] of DATA_DIRS) {
    const target = path.join(root, relDir);
    await emptyDir(target);
    const source = path.join(extractedDir, ...prefix.split("/"));
    if (await exists(source)) {
      // cp statt rename: storage/ und public/uploads liegen in Docker auf
      // verschiedenen Volumes, rename wuerde dort mit EXDEV scheitern.
      await cp(source, target, { recursive: true });
    }
  }
}
