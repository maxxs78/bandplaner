import { readFile } from "fs/promises";
import { prisma } from "@/lib/prisma";
import { LAST_RESTORE_INFO } from "@/lib/server-backups";
import { getClientIp } from "@/lib/client-ip";
import { SERVER_LOG_EVENTS, SERVER_LOG_RETENTION_DAYS, type ServerLogReason } from "@/lib/server-log-events";
import type { LastRestore } from "@/lib/server-backup";
import type { ServerLogEvent } from "@/generated/prisma/client";

const DAY_MS = 24 * 60 * 60 * 1000;
const CLEANUP_INTERVAL_MS = 6 * 60 * 60 * 1000;
// Gleiche Fehlschlaege (gleicher Anmeldename, gleiche IP) innerhalb dieses
// Fensters landen in einem Eintrag mit Zaehler.
const FAILURE_WINDOW_MS = 10 * 60 * 1000;
// Mit immer neuen Namen oder Adressen koennte sonst jede Person von aussen die
// Datenbank fluten: Nach so vielen neuen Eintraegen pro Stunde wird nur noch in
// Sammeleintraege gezaehlt. Getrennt fuer bekannte und unbekannte Konten, damit
// erfundene Namen einen Angriff auf ein echtes Konto nicht verdecken.
const PUBLIC_FAILURE_LIMIT = 100;
const PUBLIC_FAILURE_LIMIT_WINDOW_MS = 60 * 60 * 1000;
const PUBLIC_EVENTS = (Object.keys(SERVER_LOG_EVENTS) as ServerLogEvent[]).filter(
  (event) => SERVER_LOG_EVENTS[event].isPublic
);
const LOGIN_NAME_MAX_LENGTH = 100;

type ServerLogInput = {
  event: ServerLogEvent;
  /** Gesetzt = fehlgeschlagen. */
  failure?: ServerLogReason;
  /** Betroffenes Konto. */
  subjectId?: string | null;
  /** Ausloesende Person, soweit bekannt. */
  actorId?: string | null;
  /** Bandname, Backup-Datei o. ae. - nie Passwoerter oder Tokens. */
  detail?: string | null;
  /** Eingabe im Feld "E-Mail oder Benutzername" - nie das Passwortfeld. */
  loginName?: string | null;
};

/** Fremde Eingabe: Steuer- und unsichtbare Zeichen (auch Schreibrichtung) entfernen, kuerzen. */
function cleanLoginName(value: string | null | undefined): string | null {
  const cleaned = (value ?? "").slice(0, 1000).replace(/[\p{Cc}\p{Cf}\p{Cs}\u2028\u2029]/gu, "").trim();
  return Array.from(cleaned).slice(0, LOGIN_NAME_MAX_LENGTH).join("") || null;
}

type FailureKey = {
  event: ServerLogEvent;
  reason: ServerLogReason;
  subjectId: string | null;
  actorId: string | null;
  detail: string | null;
  loginName: string | null;
  ipAddress: string | null;
};

async function incrementRecentFailure(key: FailureKey): Promise<boolean> {
  const recent = await prisma.serverLogEntry.findFirst({
    where: { ...key, outcome: "FAILURE", createdAt: { gte: new Date(Date.now() - FAILURE_WINDOW_MS) } },
    orderBy: { createdAt: "desc" },
    select: { id: true },
  });
  if (!recent) return false;
  await prisma.serverLogEntry.update({ where: { id: recent.id }, data: { count: { increment: 1 } } });
  return true;
}

async function publicFailureLimitReached(key: FailureKey): Promise<boolean> {
  // Kontosperren sind selten (hoechstens eine je Konto und Sperrdauer) und werden immer einzeln festgehalten.
  if (!SERVER_LOG_EVENTS[key.event].isPublic || key.event === "ACCOUNT_LOCKED") return false;
  const entries = await prisma.serverLogEntry.count({
    where: {
      event: { in: PUBLIC_EVENTS },
      outcome: "FAILURE",
      reason: { not: "limit_reached" },
      subjectId: key.subjectId ? { not: null } : null,
      createdAt: { gte: new Date(Date.now() - PUBLIC_FAILURE_LIMIT_WINDOW_MS) },
    },
  });
  return entries >= PUBLIC_FAILURE_LIMIT;
}

async function writeFailure(key: FailureKey) {
  if (await incrementRecentFailure(key)) return;
  let entry = key;
  if (await publicFailureLimitReached(key)) {
    entry = { ...key, reason: "limit_reached", actorId: null, detail: null, loginName: null, ipAddress: null };
    if (await incrementRecentFailure(entry)) return;
  }
  await prisma.serverLogEntry.create({ data: { ...entry, outcome: "FAILURE" } });
}

// Fehlschlaege nacheinander schreiben: Sonst saehen viele gleichzeitige Anfragen
// alle denselben Stand und kaemen gemeinsam an der Obergrenze vorbei. Auf
// globalThis, weil Next.js dieses Modul in mehrere Buendel uebernehmen kann.
const shared = globalThis as unknown as { bandplanerServerLogQueue?: Promise<void> };

function enqueueFailure(key: FailureKey): Promise<void> {
  const task = (shared.bandplanerServerLogQueue ?? Promise.resolve()).then(() => writeFailure(key));
  shared.bandplanerServerLogQueue = task.catch(() => {});
  return task;
}

/**
 * Schreibt ein Ereignis ins Server-Protokoll. Wirft nie: Ein Fehler beim
 * Protokollieren darf die eigentliche Aktion (z. B. die Anmeldung) nicht
 * verhindern.
 *
 * Bei Ereignissen, die ohne Anmeldung ausloesbar sind, wird die IP-Adresse
 * mitgeschrieben (Regel und Grenzen: src/lib/client-ip.ts).
 */
export async function logServerEvent(input: ServerLogInput): Promise<void> {
  try {
    const data = {
      event: input.event,
      subjectId: input.subjectId ?? null,
      actorId: input.actorId ?? null,
      detail: input.detail ?? null,
      loginName: cleanLoginName(input.loginName),
      ipAddress: SERVER_LOG_EVENTS[input.event].isPublic ? await getClientIp() : null,
    };
    if (input.failure) {
      await enqueueFailure({ ...data, reason: input.failure });
    } else {
      await prisma.serverLogEntry.create({ data: { ...data, outcome: "SUCCESS" } });
    }
  } catch (error) {
    console.error(`[server-log] ${input.event} konnte nicht protokolliert werden:`, error);
  }
}

function retentionCutoff() {
  return new Date(Date.now() - SERVER_LOG_RETENTION_DAYS * DAY_MS);
}

async function deleteExpiredEntries() {
  await prisma.serverLogEntry.deleteMany({ where: { createdAt: { lt: retentionCutoff() } } });
}

/**
 * Ein Server-Restore laeuft vor dem Start und vor den Migrationen
 * (scripts/apply-pending-restore.mjs) und ersetzt dabei auch das Protokoll.
 * Deshalb wird sein Ergebnis erst hier, beim Start, nachgetragen - erkennbar am
 * Zeitpunkt, damit weitere Neustarts es nicht doppelt eintragen.
 */
async function logFinishedRestore() {
  let restore: LastRestore;
  try {
    restore = JSON.parse(await readFile(LAST_RESTORE_INFO, "utf8")) as LastRestore;
  } catch {
    return; // kein Restore gelaufen
  }
  const createdAt = new Date(restore.finishedAt);
  if (!(createdAt >= retentionCutoff())) return;
  if (await prisma.serverLogEntry.findFirst({ where: { event: "RESTORE_APPLIED", createdAt } })) return;

  const actor = restore.requestedBy
    ? await prisma.user.findUnique({ where: { email: restore.requestedBy }, select: { id: true } })
    : null;
  const ok = restore.status === "ok";
  await prisma.serverLogEntry.create({
    data: {
      createdAt,
      event: "RESTORE_APPLIED",
      outcome: ok ? "SUCCESS" : "FAILURE",
      reason: ok ? null : "error",
      detail: restore.source,
      actorId: actor?.id ?? null,
    },
  });
}

/** Startet Nachtrag und regelmaessiges Aufraeumen (einmal je Serverprozess). */
export function startServerLogMaintenance() {
  const state = globalThis as unknown as { bandplanerServerLogTimer?: NodeJS.Timeout };
  if (state.bandplanerServerLogTimer) return;

  const guarded = (task: () => Promise<void>) => () =>
    task().catch((error) => console.error("[server-log] Wartung fehlgeschlagen:", error));
  const cleanup = guarded(deleteExpiredEntries);

  void guarded(logFinishedRestore)();
  void cleanup();
  state.bandplanerServerLogTimer = setInterval(cleanup, CLEANUP_INTERVAL_MS);
  state.bandplanerServerLogTimer.unref();
}
