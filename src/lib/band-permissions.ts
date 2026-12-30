import type { Role } from "@/generated/prisma/client";

/**
 * Rechte-Matrix fuer Bandmitglieder (Rolle MEMBER, Band.memberPermissions) und
 * Gaeste (Rolle GUEST, Band.guestPermissions), einstellbar von Band-Admins unter
 * Band-Einstellungen -> Rechte.
 *
 * - Admins und Finanzadmins sind von der Matrix nicht betroffen (wie bisher
 *   canManageBandContent: duerfen alle Inhalte verwalten).
 * - Die Standards (DEFAULT_MEMBER_PERMISSIONS, DEFAULT_GUEST_PERMISSIONS)
 *   entsprechen exakt dem Verhalten vor Einfuehrung der Matrix - bestehende
 *   Bands aendern sich also nicht. Gaeste koennen standardmaessig nur ansehen.
 * - Finanzen sind fuer Gaeste nie Teil der Matrix (sie sehen keine Finanzen).
 * - Die "immer erlaubten" Mitmach-Funktionen gelten nur fuer Mitglieder.
 * - Immer erlaubt (nie Teil der Matrix): Zu-/Absagen, eigene Abwesenheiten,
 *   Songs vorschlagen und abstimmen, persoenliche Notizen/Anmerkungen,
 *   Uebungsschleifen, private Songdateien, Packlisten-Punkte abhaken.
 * - Nur Admins (nie Teil der Matrix): Songstatus, Songs loeschen, Mitglieder,
 *   Einstellungen.
 *
 * Bewusst ohne Server-Importe, damit auch Client-Komponenten es nutzen koennen.
 */

export const PERMISSION_LEVELS = ["VIEW", "CONTRIBUTE", "EDIT"] as const;
export type PermissionLevel = (typeof PERMISSION_LEVELS)[number];

export const PERMISSION_AREAS = [
  "events",
  "lineup",
  "songs",
  "setlists",
  "equipment",
  "locations",
  "files",
] as const;
export type PermissionArea = (typeof PERMISSION_AREAS)[number];

export const FINANCE_VISIBILITIES = ["OWN", "ALL"] as const;
export type FinanceVisibility = (typeof FINANCE_VISIBILITIES)[number];

export type MemberPermissions = Record<PermissionArea, PermissionLevel> & {
  finance: FinanceVisibility;
  /**
   * Eigenes (persoenliches) Equipment anlegen, auch wenn "Equipment" nur auf
   * "Ansehen" steht. Bestehendes eigenes Equipment bearbeiten geht immer.
   */
  ownEquipment: boolean;
  /** Getrennte Spuren einer Audiodatei hochladen, ersetzen und loeschen. */
  stemSeparation: boolean;
  /** Getrennte Spuren und Mixe daraus als Datei speichern. Anhoeren geht immer. */
  stemDownload: boolean;
};

/** Ja/Nein-Rechte neben den Bereichen. */
export const PERMISSION_FLAGS = ["ownEquipment", "stemSeparation", "stemDownload"] as const;
export type PermissionFlag = (typeof PERMISSION_FLAGS)[number];

/**
 * Waehlbare Stufen je Bereich. "Mitwirken" (anlegen + Eigenes bearbeiten) gibt
 * es nur dort, wo festgehalten wird, wer etwas angelegt hat (Termine inkl.
 * Terminumfragen: createdById, Dateien: uploadedById).
 */
export const AREA_LEVELS: Record<PermissionArea, readonly PermissionLevel[]> = {
  events: ["VIEW", "CONTRIBUTE", "EDIT"],
  lineup: ["VIEW", "EDIT"],
  songs: ["VIEW", "EDIT"],
  setlists: ["VIEW", "EDIT"],
  equipment: ["VIEW", "EDIT"],
  locations: ["VIEW", "EDIT"],
  files: ["VIEW", "CONTRIBUTE"],
};

/** Verhalten vor Einfuehrung der Matrix. */
export const DEFAULT_MEMBER_PERMISSIONS: MemberPermissions = {
  events: "CONTRIBUTE",
  lineup: "EDIT",
  songs: "EDIT",
  setlists: "EDIT",
  equipment: "EDIT",
  locations: "EDIT",
  files: "CONTRIBUTE",
  finance: "OWN",
  ownEquipment: true,
  stemSeparation: false,
  stemDownload: false,
};

/** Vorlage "Eingeschraenkt" (Vorschlag aus Issue #4). */
export const RESTRICTED_MEMBER_PERMISSIONS: MemberPermissions = {
  events: "VIEW",
  lineup: "VIEW",
  songs: "VIEW",
  setlists: "VIEW",
  equipment: "EDIT",
  locations: "VIEW",
  files: "CONTRIBUTE",
  finance: "OWN",
  ownEquipment: true,
  stemSeparation: false,
  stemDownload: false,
};

/** Verhalten fuer Gaeste vor Einfuehrung der Matrix: ueberall nur ansehen. */
export const DEFAULT_GUEST_PERMISSIONS: MemberPermissions = {
  events: "VIEW",
  lineup: "VIEW",
  songs: "VIEW",
  setlists: "VIEW",
  equipment: "VIEW",
  locations: "VIEW",
  files: "VIEW",
  finance: "OWN",
  ownEquipment: false,
  stemSeparation: false,
  stemDownload: false,
};

const LEVEL_RANK: Record<PermissionLevel, number> = { VIEW: 0, CONTRIBUTE: 1, EDIT: 2 };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Liest die gespeicherte Matrix. Unbekannte/ungueltige Eintraege fallen auf den
 * Standard zurueck, damit eine beschaedigte Einstellung nie Rechte erweitert,
 * die es vorher nicht gab, und nie die App bricht.
 */
export function parseMemberPermissions(
  raw: string | null | undefined,
  defaults: MemberPermissions = DEFAULT_MEMBER_PERMISSIONS
): MemberPermissions {
  let data: unknown = {};
  try {
    data = raw ? JSON.parse(raw) : {};
  } catch {
    data = {};
  }
  const result: MemberPermissions = { ...defaults };
  if (!isRecord(data)) return result;
  for (const area of PERMISSION_AREAS) {
    const value = data[area];
    if (typeof value === "string" && (AREA_LEVELS[area] as readonly string[]).includes(value)) {
      result[area] = value as PermissionLevel;
    }
  }
  if (data.finance === "OWN" || data.finance === "ALL") result.finance = data.finance;
  for (const flag of PERMISSION_FLAGS) {
    const value = data[flag];
    if (typeof value === "boolean") result[flag] = value;
  }
  return result;
}

/** Speichert nur Abweichungen vom Standard ("{}" = alles wie bisher). */
export function serializeMemberPermissions(
  permissions: MemberPermissions,
  defaults: MemberPermissions = DEFAULT_MEMBER_PERMISSIONS
): string {
  const diff: Record<string, string | boolean> = {};
  for (const area of PERMISSION_AREAS) {
    if (permissions[area] !== defaults[area]) diff[area] = permissions[area];
  }
  if (permissions.finance !== defaults.finance) diff.finance = permissions.finance;
  for (const flag of PERMISSION_FLAGS) {
    if (permissions[flag] !== defaults[flag]) diff[flag] = permissions[flag];
  }
  return JSON.stringify(diff);
}

export function samePermissions(a: MemberPermissions, b: MemberPermissions) {
  return (
    PERMISSION_AREAS.every((area) => a[area] === b[area]) &&
    a.finance === b.finance &&
    PERMISSION_FLAGS.every((flag) => a[flag] === b[flag])
  );
}

export type PermissionContext = {
  role: Role;
  isFinanceAdmin: boolean;
  /** Die fuer die Rolle geltende Matrix (Gaeste: guestPermissions, sonst memberPermissions). */
  permissions: MemberPermissions;
};

/** Waehlt die passende Matrix fuer die Rolle. */
export function permissionsForRole(
  role: Role,
  band: { memberPermissions: string; guestPermissions: string }
): MemberPermissions {
  return role === "GUEST"
    ? parseMemberPermissions(band.guestPermissions, DEFAULT_GUEST_PERMISSIONS)
    : parseMemberPermissions(band.memberPermissions);
}

/**
 * Admins und Finanzadmins: volle Inhaltsrechte, unabhaengig von der Matrix.
 * Gaeste nie - auch nicht, wenn sie (versehentlich) als Finanzadmin eingetragen
 * sind; das Finanzmodul selbst prueft Finanzrechte separat (canManageFinance).
 */
function bypassesMatrix(ctx: Pick<PermissionContext, "role" | "isFinanceAdmin">) {
  if (ctx.role === "GUEST") return false;
  return ctx.role === "ADMIN" || ctx.isFinanceAdmin;
}

/**
 * Darf die Person in diesem Bereich mindestens auf Stufe `level` handeln?
 * "VIEW" ist fuer alle Mitglieder inkl. Gaesten erfuellt (Ansehen regelt die
 * Mitgliedschaft selbst). Gaeste werden ueber ihre eigene Matrix geprueft. Bei "CONTRIBUTE" muss der Aufrufer zusaetzlich die
 * Eigentuemerschaft pruefen (siehe canEditOwned).
 */
export function hasPermission(ctx: PermissionContext, area: PermissionArea, level: PermissionLevel) {
  if (level === "VIEW") return true;
  if (bypassesMatrix(ctx)) return true;
  return LEVEL_RANK[ctx.permissions[area]] >= LEVEL_RANK[level];
}

/**
 * Bearbeiten/Loeschen eines einzelnen Objekts mit Urheber (Termin, Umfrage,
 * Datei): "Bearbeiten" erlaubt alles, "Mitwirken" nur Eigenes.
 */
export function canEditOwned(
  ctx: PermissionContext,
  area: PermissionArea,
  ownerId: string | null | undefined,
  userId: string
) {
  if (hasPermission(ctx, area, "EDIT")) return true;
  return hasPermission(ctx, area, "CONTRIBUTE") && ownerId === userId;
}

/**
 * Eigenes Equipment anlegen: mit "Equipment bearbeiten" ohnehin, sonst fuer
 * Mitglieder, solange "Eigenes Equipment anlegen" nicht abgeschaltet ist
 * (Gaeste: Standard aus).
 */
export function canCreateOwnEquipment(ctx: PermissionContext) {
  if (hasPermission(ctx, "equipment", "EDIT")) return true;
  return ctx.permissions.ownEquipment;
}

/** Getrennte Spuren hochladen, ersetzen und loeschen. "Songs bearbeiten" schliesst das nicht ein. */
export function canManageStems(ctx: PermissionContext) {
  return bypassesMatrix(ctx) || ctx.permissions.stemSeparation;
}

/** Getrennte Spuren und Mixe daraus als Datei speichern. */
export function canDownloadStems(ctx: PermissionContext) {
  return bypassesMatrix(ctx) || ctx.permissions.stemDownload;
}

/** Vollstaendige Finanzuebersicht ansehen (nur lesend - Verwalten bleibt bei Finanzadmins). */
export function canViewFinanceOverview(ctx: PermissionContext) {
  if (ctx.isFinanceAdmin) return true;
  // Gilt fuer Mitglieder und Admins ohne Finanzrechte gleichermassen - ein Admin
  // soll nicht weniger sehen als ein normales Mitglied.
  return ctx.role !== "GUEST" && ctx.permissions.finance === "ALL";
}

/** Nicht-Gaeste: fuer die immer erlaubten Mitmach-Funktionen (Vorschlagen, Abstimmen, ...). */
export function isParticipant(role: Role) {
  return role !== "GUEST";
}
