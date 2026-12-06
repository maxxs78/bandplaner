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

/** Liest die serverweiten Einstellungen; legt die Zeile bei Bedarf mit den Standardwerten an. */
export async function getServerSettings() {
  return prisma.serverSettings.upsert({
    where: { id: "singleton" },
    update: {},
    create: { id: "singleton" },
  });
}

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
