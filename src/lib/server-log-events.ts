import type { ServerLogEvent, ServerLogOutcome } from "@/generated/prisma/client";

/** Aufbewahrungsdauer der Server-Protokolle; aeltere Eintraege werden automatisch geloescht. */
export const SERVER_LOG_RETENTION_DAYS = 90;

export const SERVER_LOG_CATEGORIES = ["login", "account", "admin", "band", "backup"] as const;
export type ServerLogCategory = (typeof SERVER_LOG_CATEGORIES)[number];

export const SERVER_LOG_OUTCOMES: readonly ServerLogOutcome[] = ["SUCCESS", "FAILURE"];

/** Grund eines Fehlschlags - wird als Schluessel gespeichert und in der Oberflaeche uebersetzt. */
export type ServerLogReason =
  | "wrong_password"
  | "unknown_account"
  | "ambiguous_name"
  | "account_locked"
  | "too_many_attempts"
  | "invalid_token"
  | "limit_reached"
  | "error";

type EventMeta = {
  category: ServerLogCategory;
  /** Das Ereignis betrifft ein Konto (fehlt es, wurde es geloescht oder war unbekannt). */
  hasSubject: boolean;
  /** Eine andere angemeldete Person loest das Ereignis aus (fehlt sie, wurde ihr Konto geloescht). */
  hasActor: boolean;
  /** Ohne Anmeldung von aussen erreichbar - dann wird die IP-Adresse mitgeschrieben. */
  isPublic?: boolean;
};

const SELF = { hasSubject: true, hasActor: false };
const PUBLIC = { ...SELF, isPublic: true };
const ON_ACCOUNT = { hasSubject: true, hasActor: true };
const ON_SERVER = { hasSubject: false, hasActor: true };

export const SERVER_LOG_EVENTS: Record<ServerLogEvent, EventMeta> = {
  LOGIN: { category: "login", ...PUBLIC },
  ACCOUNT_LOCKED: { category: "login", ...PUBLIC },
  ACCOUNT_CREATED: { category: "account", ...PUBLIC },
  ACCOUNT_DELETED: { category: "account", ...SELF },
  PASSWORD_CHANGED: { category: "account", ...SELF },
  PASSWORD_RESET_REQUESTED: { category: "account", ...PUBLIC },
  PASSWORD_RESET: { category: "account", ...PUBLIC },
  PASSWORD_RESET_BY_ADMIN: { category: "account", ...ON_ACCOUNT },
  SERVER_ADMIN_GRANTED: { category: "admin", ...ON_ACCOUNT },
  SERVER_ADMIN_REVOKED: { category: "admin", ...ON_ACCOUNT },
  BAND_CREATION_GRANTED: { category: "admin", ...ON_ACCOUNT },
  BAND_CREATION_REVOKED: { category: "admin", ...ON_ACCOUNT },
  SETTINGS_CHANGED: { category: "admin", ...ON_SERVER },
  BAND_DELETED: { category: "band", ...ON_SERVER },
  BAND_RESTORED: { category: "band", ...ON_SERVER },
  BACKUP_CREATED: { category: "backup", ...ON_SERVER },
  BACKUP_UPLOADED: { category: "backup", ...ON_SERVER },
  BACKUP_DOWNLOADED: { category: "backup", ...ON_SERVER },
  BACKUP_DELETED: { category: "backup", ...ON_SERVER },
  RESTORE_SCHEDULED: { category: "backup", ...ON_SERVER },
  RESTORE_CANCELLED: { category: "backup", ...ON_SERVER },
  // Laeuft beim Serverstart; die vormerkende Person ist bekannt, solange ihr
  // Konto auch im eingespielten Stand existiert.
  RESTORE_APPLIED: { category: "backup", hasSubject: false, hasActor: false },
};

export function eventsOfCategory(category: ServerLogCategory): ServerLogEvent[] {
  return (Object.keys(SERVER_LOG_EVENTS) as ServerLogEvent[]).filter(
    (event) => SERVER_LOG_EVENTS[event].category === category
  );
}

/** Serverweite Einstellungen, deren Aenderung protokolliert wird. */
export const LOGGED_SETTINGS = [
  "bandCreationPolicy",
  "bandStorageQuotaGb",
  "pwaEnabled",
  "pushEnabled",
  "updateCheckEnabled",
  "highSoundPack",
  "stemModel4Enabled",
  "stemModel6Enabled",
] as const;
export type LoggedSetting = (typeof LOGGED_SETTINGS)[number];
export type LoggedSettings = Partial<Record<LoggedSetting, string | boolean | number>>;

/** Nur die geaenderten Einstellungen als "schluessel=neuerWert;…"; null, wenn sich nichts geaendert hat. */
export function describeSettingsChange(before: LoggedSettings, after: LoggedSettings): string | null {
  const changes = LOGGED_SETTINGS.filter((key) => after[key] !== undefined && after[key] !== before[key]);
  return changes.length > 0 ? changes.map((key) => `${key}=${after[key]}`).join(";") : null;
}

export function parseSettingsChange(detail: string): { key: LoggedSetting; value: string }[] {
  return detail.split(";").flatMap((part) => {
    const [key, value] = part.split("=");
    return value !== undefined && (LOGGED_SETTINGS as readonly string[]).includes(key!)
      ? [{ key: key as LoggedSetting, value }]
      : [];
  });
}
