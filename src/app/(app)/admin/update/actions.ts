"use server";

import { getTranslations } from "next-intl/server";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireServerAdmin } from "@/lib/access";
import { getServerSettings } from "@/lib/server-settings";
import { runUpdateCheck } from "@/lib/update-check";

export type UpdateFormState = { error?: string; success?: string } | undefined;

/** "Jetzt pruefen" - funktioniert auch bei abgeschalteter automatischer Pruefung. */
export async function checkForUpdatesAction(): Promise<UpdateFormState> {
  await requireServerAdmin();
  const t = await getTranslations("admin.update");
  const status = await runUpdateCheck();
  revalidatePath("/admin", "layout");
  if (status.error) return { error: t(status.error === "invalid" ? "checkInvalid" : "checkFailed") };
  return { success: status.result?.newer.length ? t("checkFoundUpdate") : t("checkUpToDate") };
}

export async function saveUpdateCheckSettingAction(enabled: boolean): Promise<UpdateFormState> {
  await requireServerAdmin();
  const t = await getTranslations("admin.update");
  await getServerSettings();
  await prisma.serverSettings.update({ where: { id: "singleton" }, data: { updateCheckEnabled: enabled } });
  revalidatePath("/admin", "layout");
  return { success: t("autoCheckSaved") };
}
