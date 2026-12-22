"use server";

import { cookies, headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { getTranslations } from "next-intl/server";
import { z } from "zod";
import { requireUser } from "@/lib/access";
import { prisma } from "@/lib/prisma";
import { describeDevice, getPushPublicKey, isAllowedPushEndpoint, sendPushToDevices } from "@/lib/push";
import { PUSH_DEVICE_COOKIE } from "@/lib/push-device-cookie";

const MAX_DEVICES = 20;

const subscriptionSchema = z.object({
  endpoint: z.string().refine(isAllowedPushEndpoint),
  p256dh: z.string().regex(/^[A-Za-z0-9_-]{80,100}={0,2}$/),
  auth: z.string().regex(/^[A-Za-z0-9_-]{20,30}={0,2}$/),
  isTouchMac: z.boolean(),
});

export type PushActionResult = { ok: boolean };

/** Meldet dieses Geraet an. War es auf ein anderes Konto angemeldet, wechselt es. */
export async function subscribePushAction(input: z.infer<typeof subscriptionSchema>): Promise<PushActionResult> {
  const user = await requireUser();
  const parsed = subscriptionSchema.safeParse(input);
  if (!parsed.success || !(await getPushPublicKey())) return { ok: false };

  const { endpoint, isTouchMac, ...keys } = parsed.data;
  const deviceLabel = describeDevice((await headers()).get("user-agent") ?? "", isTouchMac);
  const device = await prisma.pushSubscription.upsert({
    where: { endpoint },
    update: { ...keys, deviceLabel, userId: user.id, createdAt: new Date() },
    create: { endpoint, ...keys, deviceLabel, userId: user.id },
  });

  const surplus = await prisma.pushSubscription.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
    skip: MAX_DEVICES,
    select: { id: true },
  });
  if (surplus.length > 0) {
    await prisma.pushSubscription.deleteMany({ where: { id: { in: surplus.map((d) => d.id) } } });
  }

  // Merkt sich das Geraet, damit Abmelden hier auch die Benachrichtigungen beendet.
  (await cookies()).set(PUSH_DEVICE_COOKIE, device.id, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 400 * 24 * 60 * 60,
  });
  revalidatePath("/profile");
  return { ok: true };
}

export async function unsubscribePushAction(endpoint: string): Promise<PushActionResult> {
  const user = await requireUser();
  await prisma.pushSubscription.deleteMany({ where: { endpoint: String(endpoint), userId: user.id } });
  (await cookies()).delete(PUSH_DEVICE_COOKIE);
  revalidatePath("/profile");
  return { ok: true };
}

export async function removePushDeviceAction(deviceId: string): Promise<PushActionResult> {
  const user = await requireUser();
  await prisma.pushSubscription.deleteMany({ where: { id: String(deviceId), userId: user.id } });
  revalidatePath("/profile");
  return { ok: true };
}

/** Ist dieses Geraet fuer das angemeldete Konto registriert? */
export async function isPushDeviceAction(endpoint: string): Promise<boolean> {
  const user = await requireUser();
  return (await prisma.pushSubscription.count({ where: { endpoint: String(endpoint), userId: user.id } })) > 0;
}

export async function sendTestPushAction(endpoint: string): Promise<PushActionResult> {
  const user = await requireUser();
  const t = await getTranslations("appSetup");
  const devices = await prisma.pushSubscription.findMany({ where: { endpoint: String(endpoint), userId: user.id } });
  const reached = await sendPushToDevices(devices, {
    title: t("testTitle"),
    body: t("testBody"),
    path: "/profile#app",
  });
  revalidatePath("/profile");
  return { ok: reached.length > 0 };
}
