"use server";

import bcrypt from "bcryptjs";
import { getTranslations } from "next-intl/server";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireServerAdmin } from "@/lib/access";
import { deleteStoredBackup, resolveBackupPath, backupKindFromName } from "@/lib/server-backups";
import {
  cancelPendingRestore,
  createServerBackup,
  dismissLastRestore,
  getPendingRestore,
  scheduleServerRestore,
} from "@/lib/server-backup";
import { importBandBackupArchive } from "@/lib/band-backup-import";
import { logServerEvent } from "@/lib/server-log";
import { BandBackupImportError } from "@/lib/band-backup-shared";

export type BackupFormState = { error?: string; success?: string; name?: string } | undefined;

function refresh() {
  revalidatePath("/admin/backups");
}

export async function createServerBackupAction(): Promise<BackupFormState> {
  const user = await requireServerAdmin();
  const t = await getTranslations("admin.backups");
  const dbUser = await prisma.user.findUniqueOrThrow({ where: { id: user.id }, select: { email: true } });
  try {
    const { name } = await createServerBackup(dbUser.email);
    await logServerEvent({ event: "BACKUP_CREATED", actorId: user.id, detail: name });
    refresh();
    return { success: t("serverBackup.created", { name }), name };
  } catch (err) {
    console.error("Server-Backup fehlgeschlagen:", err);
    await logServerEvent({ event: "BACKUP_CREATED", failure: "error", actorId: user.id });
    return { error: t("serverBackup.failed") };
  }
}

export async function deleteBackupAction(name: string): Promise<BackupFormState> {
  const user = await requireServerAdmin();
  const t = await getTranslations("admin.backups");
  const ok = await deleteStoredBackup(name);
  if (ok) await logServerEvent({ event: "BACKUP_DELETED", actorId: user.id, detail: name });
  refresh();
  return ok ? { success: t("stored.deleted", { name }) } : { error: t("stored.notFound") };
}

/** Band-Backup aus der Ablage als neue Band wiederherstellen (Server-Admin wird nicht Mitglied). */
export async function restoreBandFromStoredAction(name: string): Promise<BackupFormState> {
  const user = await requireServerAdmin();
  const t = await getTranslations("admin.backups");
  const filePath = resolveBackupPath(name);
  if (!filePath || backupKindFromName(name) !== "band") return { error: t("stored.notFound") };
  try {
    const result = await importBandBackupArchive(filePath, user.id, { addImporterAsAdmin: false });
    await logServerEvent({ event: "BAND_RESTORED", actorId: user.id, detail: result.bandName });
    revalidatePath("/admin/bands");
    return { success: t("bandRestore.done", { name: result.bandName }) };
  } catch (err) {
    await logServerEvent({ event: "BAND_RESTORED", failure: "error", actorId: user.id, detail: name });
    if (err instanceof BandBackupImportError) return { error: err.message };
    console.error("Band-Wiederherstellung aus Ablage fehlgeschlagen:", err);
    return { error: t("bandRestore.failed") };
  }
}

/**
 * Merkt ein Server-Backup aus der Ablage fuer das Einspielen beim naechsten
 * Neustart vor. Ersetzt dann ALLE Daten - deshalb Passwort-Bestaetigung.
 */
export async function scheduleServerRestoreAction(
  name: string,
  _prevState: BackupFormState,
  formData: FormData
): Promise<BackupFormState> {
  const sessionUser = await requireServerAdmin();
  const t = await getTranslations("admin.backups");

  const filePath = resolveBackupPath(name);
  if (!filePath || backupKindFromName(name) === "band") return { error: t("stored.notFound") };

  const user = await prisma.user.findUniqueOrThrow({
    where: { id: sessionUser.id },
    select: { passwordHash: true, email: true },
  });
  const password = String(formData.get("password") ?? "");
  if (!password || !(await bcrypt.compare(password, user.passwordHash))) {
    await logServerEvent({
      event: "RESTORE_SCHEDULED",
      failure: "wrong_password",
      actorId: sessionUser.id,
      detail: name,
    });
    return { error: t("serverRestore.wrongPassword") };
  }

  try {
    await scheduleServerRestore({ zipPath: filePath, source: name, requestedBy: user.email, moveSource: false });
  } catch (err) {
    await logServerEvent({ event: "RESTORE_SCHEDULED", failure: "error", actorId: sessionUser.id, detail: name });
    return { error: err instanceof Error ? err.message : t("serverRestore.failed") };
  }
  await logServerEvent({ event: "RESTORE_SCHEDULED", actorId: sessionUser.id, detail: name });
  refresh();
  return { success: t("serverRestore.scheduled") };
}

export async function cancelPendingRestoreAction(): Promise<void> {
  const user = await requireServerAdmin();
  const pending = await getPendingRestore();
  await cancelPendingRestore();
  if (pending) await logServerEvent({ event: "RESTORE_CANCELLED", actorId: user.id, detail: pending.source });
  refresh();
}

export async function dismissLastRestoreAction(): Promise<void> {
  await requireServerAdmin();
  await dismissLastRestore();
  refresh();
}
