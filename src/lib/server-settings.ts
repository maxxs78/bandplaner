import { cache } from "react";
import { prisma } from "@/lib/prisma";
import type { BandCreationPolicy } from "@/generated/prisma/client";

export const BAND_CREATION_POLICIES: readonly BandCreationPolicy[] = [
  "ALL",
  "SELECTED",
  "ADMINS_ONLY",
];

export function isBandCreationPolicy(value: unknown): value is BandCreationPolicy {
  return typeof value === "string" && (BAND_CREATION_POLICIES as readonly string[]).includes(value);
}

/** Grenzen fuer den einstellbaren Speicherplatz je Band (ganze GB). */
export const MIN_BAND_STORAGE_QUOTA_GB = 1;
export const MAX_BAND_STORAGE_QUOTA_GB = 1000;

/** Liest die serverweiten Einstellungen; legt die Zeile bei Bedarf mit den Standardwerten an. */
export async function getServerSettings() {
  return prisma.serverSettings.upsert({
    where: { id: "singleton" },
    update: {},
    create: { id: "singleton" },
  });
}

/** App-Schalter fuer Root-Layout, Manifest und Profil - ohne Schreibzugriff und ohne Schluessel. */
export const getAppSettings = cache(async () => {
  const settings = await prisma.serverSettings.findUnique({
    where: { id: "singleton" },
    select: { pwaEnabled: true, pushEnabled: true },
  });
  return settings ?? { pwaEnabled: true, pushEnabled: false };
});

/**
 * Darf diese Person neue Bands anlegen bzw. per Backup wiederherstellen?
 * Server-Admins duerfen immer; sonst entscheidet ServerSettings.bandCreationPolicy.
 */
export async function canCreateBand(userId: string): Promise<boolean> {
  const [user, settings] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: { isServerAdmin: true, canCreateBands: true },
    }),
    getServerSettings(),
  ]);
  if (!user) return false;
  if (user.isServerAdmin) return true;
  if (settings.bandCreationPolicy === "ALL") return true;
  if (settings.bandCreationPolicy === "SELECTED") return user.canCreateBands;
  return false;
}
