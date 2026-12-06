#!/usr/bin/env node
/**
 * Spielt ein vorgemerktes Server-Restore ein (Server-Administration ->
 * Backups -> "Beim nächsten Neustart wiederherstellen"). Laeuft beim
 * Containerstart in docker-entrypoint.sh VOR "prisma migrate deploy" (und
 * lokal in scripts/dev.mjs vor "next dev"), also wenn die App die Datenbank
 * noch nicht geoeffnet hat. Aeltere Backups werden danach von den Migrationen
 * automatisch auf den aktuellen Stand gebracht.
 *
 * Sicherheitsnetz: Bevor irgendetwas ersetzt wird, entsteht ein vollstaendiges
 * Backup des aktuellen Stands (storage/backups/pre-restore-<zeit>.zip). Schlaegt
 * das fehl, wird nichts veraendert. Das Ergebnis landet in
 * storage/backups/last-restore.json und wird im Admin-Bereich angezeigt.
 *
 * Ohne vorgemerktes Restore beendet sich das Skript sofort und tut nichts.
 */
import { readFile, rm, stat, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

// Lokal (npm run dev) steht DATABASE_URL nur in der .env; im Container setzt
// docker-compose die Variable direkt.
if (!process.env.DATABASE_URL) {
  try {
    await import("dotenv/config");
  } catch {
    // dotenv nicht verfuegbar - dann gilt der Standard file:./dev.db
  }
}

const pendingDir = path.join(root, "storage", "pending-restore");
const pendingZip = path.join(pendingDir, "restore.zip");
const pendingInfo = path.join(pendingDir, "pending.json");
const backupDir = path.join(root, "storage", "backups");
const resultFile = path.join(backupDir, "last-restore.json");

async function exists(p) {
  try {
    await stat(p);
    return true;
  } catch {
    return false;
  }
}

function timestamp(date = new Date()) {
  return date.toISOString().slice(0, 19).replace("T", "_").replace(/:/g, "-");
}

async function writeResult(result) {
  await mkdir(backupDir, { recursive: true });
  await writeFile(resultFile, JSON.stringify({ ...result, finishedAt: new Date().toISOString() }, null, 2));
}

// Netzlaufwerke/Docker-Volumes melden beim rekursiven Loeschen gelegentlich
// kurzzeitig ENOTEMPTY/EBUSY - daher mit Wiederholungen.
const RM_OPTS = { recursive: true, force: true, maxRetries: 5, retryDelay: 200 };

/**
 * Entfernt die Vormerkung. Entscheidend ist nur restore.zip (sonst liefe das
 * Restore beim naechsten Start erneut); Reste des Entpack-Verzeichnisses sind
 * harmlos und werden beim naechsten Restore ohnehin geleert.
 */
async function clearPending() {
  try {
    await rm(pendingZip, { force: true });
  } catch (err) {
    console.error(`[restore] restore.zip konnte nicht entfernt werden: ${err instanceof Error ? err.message : err}`);
  }
  await rm(pendingDir, RM_OPTS).catch(() => {});
}

if (!(await exists(pendingZip))) {
  process.exit(0);
}

// Erst jetzt laden: ein normaler Start ohne Vormerkung haengt so nicht von
// archiver/yauzl/better-sqlite3 ab.
const {
  createServerBackupZip,
  extractServerBackupZip,
  replaceServerData,
  resolveDatabasePath,
  validateServerBackupZip,
} = await import("./server-backup-core.mjs");

let info = {};
try {
  info = JSON.parse(await readFile(pendingInfo, "utf8"));
} catch {
  // ohne Zusatzinfos weitermachen
}

const log = (msg) => console.log(`[restore] ${msg}`);
const dbPath = resolveDatabasePath(root);
const extractedDir = path.join(pendingDir, "extracted");
let safetyBackup = null;
let replacing = false;

try {
  log(`Vorgemerktes Server-Restore gefunden (${info.source ?? "restore.zip"}).`);
  const manifest = await validateServerBackupZip(pendingZip);
  log(`Backup geprüft: erstellt ${manifest.createdAt}, App-Version ${manifest.appVersion ?? "?"}.`);

  if (await exists(dbPath)) {
    safetyBackup = `pre-restore-${timestamp()}.zip`;
    log(`Sichere aktuellen Stand nach storage/backups/${safetyBackup} …`);
    await createServerBackupZip({
      root,
      dbPath,
      outPath: path.join(backupDir, safetyBackup),
      tmpDir: path.join(root, "storage", "tmp-import"),
      meta: { reason: "pre-restore", appVersion: info.appVersion },
    });
  }

  log("Entpacke Backup …");
  await rm(extractedDir, RM_OPTS);
  await extractServerBackupZip(pendingZip, extractedDir);

  log("Ersetze Datenbank und Dateien …");
  replacing = true;
  await replaceServerData({ root, dbPath, extractedDir });

  await writeResult({
    status: "ok",
    source: info.source ?? null,
    requestedBy: info.requestedBy ?? null,
    backupCreatedAt: manifest.createdAt,
    safetyBackup,
  });
  log("Server-Restore abgeschlossen.");
  await clearPending();
} catch (err) {
  const message = err instanceof Error ? err.message : String(err);
  console.error(`[restore] FEHLGESCHLAGEN: ${message}`);
  await writeResult({
    status: "error",
    source: info.source ?? null,
    requestedBy: info.requestedBy ?? null,
    error: message,
    safetyBackup,
    partiallyApplied: replacing,
  }).catch(() => {});
  // Vormerkung entfernen, damit nicht jeder weitere Start erneut scheitert.
  // War das Ersetzen schon angelaufen, kann der vorherige Stand ueber die
  // Sicherung (safetyBackup) im Admin-Bereich wiederhergestellt werden.
  await clearPending();
  if (replacing) {
    console.error(
      `[restore] Daten wurden teilweise ersetzt. Vorheriger Stand liegt in storage/backups/${safetyBackup}.`
    );
  }
}
