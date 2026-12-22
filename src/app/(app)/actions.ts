"use server";

import { signOut } from "@/lib/auth";
import { requireUser } from "@/lib/access";
import { prisma } from "@/lib/prisma";
import { isLocale } from "@/i18n/config";
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { PUSH_DEVICE_COOKIE } from "@/lib/push-device-cookie";

export async function signOutAction() {
  // Auf diesem Geraet sollen nach dem Abmelden keine Benachrichtigungen mehr erscheinen.
  const cookieStore = await cookies();
  const deviceId = cookieStore.get(PUSH_DEVICE_COOKIE)?.value;
  if (deviceId) {
    const user = await requireUser();
    await prisma.pushSubscription.deleteMany({ where: { id: deviceId, userId: user.id } });
    cookieStore.delete(PUSH_DEVICE_COOKIE);
  }
  await signOut({ redirectTo: "/login" });
}

/** Speichert die Sprachwahl dauerhaft im Konto - wirkt kontobezogen ueber alle Geraete. */
export async function updateLocaleAction(locale: string) {
  if (!isLocale(locale)) return;
  const user = await requireUser();
  await prisma.user.update({ where: { id: user.id }, data: { locale } });
  revalidatePath("/", "layout");
}
