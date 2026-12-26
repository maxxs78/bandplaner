"use server";

import bcrypt from "bcryptjs";
import { getTranslations } from "next-intl/server";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireServerAdmin } from "@/lib/access";
import { isMailConfigured, sendMail } from "@/lib/mail";
import { deleteBandCompletely, storeBandBackup } from "@/lib/band-admin";
import { logServerEvent } from "@/lib/server-log";

export type BandAdminFormState = { error?: string; success?: string } | undefined;

const MAX_SUBJECT_LENGTH = 200;
const MAX_MESSAGE_LENGTH = 5000;

/** Schickt eine Nachricht der Server-Administration per E-Mail an alle Admins einer Band. */
export async function sendMessageToBandAdminsAction(
  bandId: string,
  _prevState: BandAdminFormState,
  formData: FormData
): Promise<BandAdminFormState> {
  const sessionUser = await requireServerAdmin();
  const t = await getTranslations("admin.bands.message");

  if (!isMailConfigured()) return { error: t("mailNotConfigured") };

  const subject = String(formData.get("subject") ?? "").trim();
  const message = String(formData.get("message") ?? "").trim();
  if (!subject || !message) return { error: t("required") };
  if (subject.length > MAX_SUBJECT_LENGTH || message.length > MAX_MESSAGE_LENGTH) {
    return { error: t("tooLong") };
  }

  const [band, sender] = await Promise.all([
    prisma.band.findUnique({
      where: { id: bandId },
      select: {
        name: true,
        memberships: { where: { role: "ADMIN" }, select: { user: { select: { email: true } } } },
      },
    }),
    prisma.user.findUniqueOrThrow({ where: { id: sessionUser.id }, select: { name: true, email: true } }),
  ]);
  if (!band) return { error: t("bandNotFound") };

  const recipients = band.memberships.map((m) => m.user.email);
  if (recipients.length === 0) return { error: t("noAdmins") };

  const sent = await sendMail({
    to: recipients,
    replyTo: sender.email,
    subject: `[Bandplaner] ${subject}`,
    text: `${message}\n\n--\n${t("footer", { name: sender.name, band: band.name })}`,
  });
  if (!sent) return { error: t("sendFailed") };

  return { success: t("sent", { count: recipients.length }) };
}

/**
 * Loescht eine Band endgueltig - mit doppeltem Boden: (1) Bandname muss exakt
 * eingegeben werden, (2) das eigene Passwort muss stimmen, und (3) vorher wird
 * automatisch ein vollstaendiges Backup in der Server-Backup-Ablage erzeugt.
 * Schlaegt das Backup fehl, wird nicht geloescht.
 */
export async function deleteBandAction(
  bandId: string,
  _prevState: BandAdminFormState,
  formData: FormData
): Promise<BandAdminFormState> {
  const sessionUser = await requireServerAdmin();
  const t = await getTranslations("admin.bands.delete");

  const band = await prisma.band.findUnique({ where: { id: bandId }, select: { name: true } });
  if (!band) return { error: t("bandNotFound") };

  const confirmName = String(formData.get("confirmName") ?? "").trim();
  if (confirmName !== band.name.trim()) return { error: t("nameMismatch") };

  const password = String(formData.get("password") ?? "");
  const user = await prisma.user.findUniqueOrThrow({
    where: { id: sessionUser.id },
    select: { passwordHash: true },
  });
  if (!password || !(await bcrypt.compare(password, user.passwordHash))) {
    await logServerEvent({
      event: "BAND_DELETED",
      failure: "wrong_password",
      actorId: sessionUser.id,
      detail: band.name,
    });
    return { error: t("wrongPassword") };
  }

  let backupName: string;
  try {
    backupName = (await storeBandBackup(bandId, sessionUser.id)).name;
  } catch (err) {
    console.error("Backup vor dem Löschen der Band fehlgeschlagen:", err);
    await logServerEvent({ event: "BAND_DELETED", failure: "error", actorId: sessionUser.id, detail: band.name });
    return { error: t("backupFailed") };
  }

  await logServerEvent({ event: "BACKUP_CREATED", actorId: sessionUser.id, detail: backupName });

  await deleteBandCompletely(bandId);
  await logServerEvent({ event: "BAND_DELETED", actorId: sessionUser.id, detail: band.name });

  revalidatePath("/admin/bands");
  revalidatePath("/admin/backups");
  revalidatePath("/dashboard");
  return { success: t("deleted", { name: band.name, backup: backupName }) };
}
