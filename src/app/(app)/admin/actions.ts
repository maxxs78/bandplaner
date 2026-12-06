"use server";

import { getTranslations } from "next-intl/server";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireServerAdmin } from "@/lib/access";
import { isBandCreationPolicy } from "@/lib/server-settings";

export type AdminFormState = { error?: string; success?: string } | undefined;

/**
 * Speichert alle Einstellungen des Admin-Bereichs auf einmal: die Regel fuer
 * die Band-Erstellung und die Berechtigungen aller Konten. Das Formular schickt
 * je Konto ein `userId`-Feld sowie die Checkboxen `isServerAdmin:<id>` und
 * `canCreateBands:<id>` (nur gesetzt, wenn angehakt).
 */
export async function saveServerAdminSettingsAction(
  _prevState: AdminFormState,
  formData: FormData
): Promise<AdminFormState> {
  await requireServerAdmin();
  const t = await getTranslations("admin");

  const policy = formData.get("bandCreationPolicy");
  if (!isBandCreationPolicy(policy)) {
    return { error: t("invalidInput") };
  }

  const submittedIds = [...new Set(formData.getAll("userId").map(String))];
  const users = await prisma.user.findMany({
    where: { id: { in: submittedIds } },
    select: { id: true },
  });
  const knownIds = new Set(users.map((u) => u.id));

  const updates = submittedIds
    .filter((id) => knownIds.has(id))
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

  await prisma.$transaction([
    prisma.serverSettings.upsert({
      where: { id: "singleton" },
      update: { bandCreationPolicy: policy },
      create: { id: "singleton", bandCreationPolicy: policy },
    }),
    ...updates.map((u) =>
      prisma.user.update({
        where: { id: u.id },
        data: { isServerAdmin: u.isServerAdmin, canCreateBands: u.canCreateBands },
      })
    ),
  ]);

  revalidatePath("/admin");
  revalidatePath("/dashboard");
  return { success: t("saved") };
}
