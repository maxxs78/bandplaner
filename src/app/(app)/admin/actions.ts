"use server";

import { getTranslations } from "next-intl/server";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireServerAdmin } from "@/lib/access";
import { getServerSettings, isBandCreationPolicy } from "@/lib/server-settings";
import { logServerEvent } from "@/lib/server-log";
import { describeSettingsChange } from "@/lib/server-log-events";
import { ensureVapidKeys } from "@/lib/push";

export type AdminFormState = { error?: string; success?: string } | undefined;

/**
 * Speichert alle Einstellungen des Admin-Bereichs auf einmal: die Regel fuer
 * die Band-Erstellung, die App-Schalter und die Berechtigungen aller Konten. Das Formular schickt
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
  };

  const previousSettings = await getServerSettings();

  await prisma.$transaction([
    prisma.serverSettings.upsert({
      where: { id: "singleton" },
      update: { bandCreationPolicy: policy, ...app },
      create: { id: "singleton", bandCreationPolicy: policy, ...app },
    }),
    ...updates.map((u) =>
      prisma.user.update({
        where: { id: u.id },
        data: { isServerAdmin: u.isServerAdmin, canCreateBands: u.canCreateBands },
      })
    ),
  ]);

  const settingsChange = describeSettingsChange(previousSettings, { bandCreationPolicy: policy, ...app });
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
