"use server";

import { getTranslations } from "next-intl/server";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireServerAdmin } from "@/lib/access";
import {
  getServerSettings,
  isBandCreationPolicy,
  MAX_BAND_STORAGE_QUOTA_GB,
  MIN_BAND_STORAGE_QUOTA_GB,
} from "@/lib/server-settings";
import { logServerEvent } from "@/lib/server-log";
import { describeSettingsChange } from "@/lib/server-log-events";
import { ensureVapidKeys } from "@/lib/push";
import { licensesConfirmed, stemModelFlagsFrom } from "@/lib/stem-models";
import {
  deleteSoundPack,
  getSoundPackStatus,
  hasHighSoundPack,
  startSoundPackDownload,
  type SoundPackStatus,
} from "@/lib/sound-pack";

export type AdminFormState = { error?: string; success?: string } | undefined;

/**
 * Speichert alle Einstellungen des Admin-Bereichs auf einmal: die Regel fuer
 * die Band-Erstellung, der Speicherplatz je Band, die KI-Modelle, die App-Schalter und die Berechtigungen aller Konten. Das Formular schickt
 * je Konto ein `userId`-Feld sowie die Checkboxen `isServerAdmin:<id>` und
 * `canCreateBands:<id>` (nur gesetzt, wenn angehakt).
 */
export async function saveServerAdminSettingsAction(
  _prevState: AdminFormState,
  formData: FormData
): Promise<AdminFormState> {
  const sessionUser = await requireServerAdmin();
  const t = await getTranslations("admin");

  const policy = formData.get("bandCreationPolicy");
  if (!isBandCreationPolicy(policy)) {
    return { error: t("invalidInput") };
  }

  const quotaInput = String(formData.get("bandStorageQuotaGb") ?? "").trim();
  const bandStorageQuotaGb = /^\d+$/.test(quotaInput) ? Number(quotaInput) : NaN;
  if (!(bandStorageQuotaGb >= MIN_BAND_STORAGE_QUOTA_GB && bandStorageQuotaGb <= MAX_BAND_STORAGE_QUOTA_GB)) {
    return { error: t("storage.invalid", { min: MIN_BAND_STORAGE_QUOTA_GB, max: MAX_BAND_STORAGE_QUOTA_GB }) };
  }

  const submittedIds = [...new Set(formData.getAll("userId").map(String))];
  const users = await prisma.user.findMany({
    where: { id: { in: submittedIds } },
    select: { id: true, isServerAdmin: true, canCreateBands: true },
  });
  const before = new Map(users.map((u) => [u.id, u]));

  const updates = submittedIds
    .filter((id) => before.has(id))
    .map((id) => ({
      id,
      isServerAdmin: formData.get(`isServerAdmin:${id}`) === "on",
      canCreateBands: formData.get(`canCreateBands:${id}`) === "on",
    }));

  // Mindestens ein Server-Admin muss uebrig bleiben, sonst waere der
  // Admin-Bereich fuer niemanden mehr erreichbar. Konten, die nicht im
  // Formular standen (z. B. inzwischen neu registriert), behalten ihren Wert.
  const remainingAdmins =
    updates.filter((u) => u.isServerAdmin).length +
    (await prisma.user.count({
      where: { isServerAdmin: true, id: { notIn: updates.map((u) => u.id) } },
    }));
  if (remainingAdmins === 0) {
    return { error: t("lastServerAdmin") };
  }

  const app = {
    pwaEnabled: formData.get("pwaEnabled") === "on",
    pushEnabled: formData.get("pushEnabled") === "on",
    ...stemModelFlagsFrom(formData),
  };

  const previousSettings = await getServerSettings();
  if (!licensesConfirmed(previousSettings, app, formData)) {
    return { error: (await getTranslations("stems.modelSwitches"))("confirmMissing") };
  }

  await prisma.$transaction([
    prisma.serverSettings.upsert({
      where: { id: "singleton" },
      update: { bandCreationPolicy: policy, bandStorageQuotaGb, ...app },
      create: { id: "singleton", bandCreationPolicy: policy, bandStorageQuotaGb, ...app },
    }),
    ...updates.map((u) =>
      prisma.user.update({
        where: { id: u.id },
        data: { isServerAdmin: u.isServerAdmin, canCreateBands: u.canCreateBands },
      })
    ),
  ]);

  const settingsChange = describeSettingsChange(previousSettings, { bandCreationPolicy: policy, bandStorageQuotaGb, ...app });
  if (settingsChange) {
    await logServerEvent({ event: "SETTINGS_CHANGED", actorId: sessionUser.id, detail: settingsChange });
  }
  for (const u of updates) {
    const previous = before.get(u.id)!;
    const entry = { subjectId: u.id, actorId: sessionUser.id };
    if (u.isServerAdmin !== previous.isServerAdmin) {
      await logServerEvent({ ...entry, event: u.isServerAdmin ? "SERVER_ADMIN_GRANTED" : "SERVER_ADMIN_REVOKED" });
    }
    if (u.canCreateBands !== previous.canCreateBands) {
      await logServerEvent({ ...entry, event: u.canCreateBands ? "BAND_CREATION_GRANTED" : "BAND_CREATION_REVOKED" });
    }
  }

  if (app.pushEnabled) await ensureVapidKeys();

  // Das Manifest wird im Root-Layout verlinkt.
  revalidatePath("/", "layout");
  return { success: t("saved") };
}

export async function getSoundPackStatusAction(): Promise<SoundPackStatus> {
  await requireServerAdmin();
  return getSoundPackStatus();
}

/** Startet das Laden; den Fortschritt liefert getSoundPackStatusAction. */
export async function downloadSoundPackAction(): Promise<SoundPackStatus> {
  const user = await requireServerAdmin();
  if (!(await hasHighSoundPack())) {
    startSoundPackDownload(() =>
      logServerEvent({ event: "SETTINGS_CHANGED", actorId: user.id, detail: "highSoundPack=true" })
    );
  }
  return getSoundPackStatus();
}

export async function deleteSoundPackAction(): Promise<SoundPackStatus> {
  const user = await requireServerAdmin();
  if (await hasHighSoundPack()) {
    await deleteSoundPack();
    await logServerEvent({ event: "SETTINGS_CHANGED", actorId: user.id, detail: "highSoundPack=false" });
  }
  return getSoundPackStatus();
}
