import webpush from "web-push";
import { prisma } from "@/lib/prisma";
import packageJson from "../../package.json";

const SEND_TIMEOUT_MS = 10_000;
/** So lange versucht der Push-Dienst die Zustellung an ein ausgeschaltetes Geraet. */
const TTL_SECONDS = 24 * 60 * 60;
const MAX_BODY_LENGTH = 400;

export type PushPayload = { title: string; body: string; path: string };
export type PushTarget = { id: string; userId: string; endpoint: string; p256dh: string; auth: string };

/**
 * Nur die Push-Dienste der Browserhersteller. Die Adresse kommt vom Browser
 * der angemeldeten Person - ohne Pruefung koennte sie den Server beliebige
 * (auch interne) Adressen aufrufen lassen.
 */
const PUSH_HOSTS = [
  "fcm.googleapis.com",
  // Von einigen Chrome-Versionen statt fcm.googleapis.com benutzt.
  "jmt17.google.com",
  "push.apple.com",
  "push.services.mozilla.com",
  "notify.windows.com",
];

export function isAllowedPushEndpoint(value: string) {
  if (value.length > 2000) return false;
  try {
    const url = new URL(value);
    return (
      url.protocol === "https:" &&
      url.port === "" &&
      !url.username &&
      PUSH_HOSTS.some((host) => url.hostname === host || url.hostname.endsWith(`.${host}`))
    );
  } catch {
    return false;
  }
}

/**
 * Schluesselpaar des Servers (VAPID), einmalig beim ersten Einschalten erzeugt.
 * Nie neu erzeugen: Alle angemeldeten Geraete sind an diesen Schluessel gebunden.
 */
export async function ensureVapidKeys() {
  const { publicKey, privateKey } = webpush.generateVAPIDKeys();
  await prisma.serverSettings.updateMany({
    where: { id: "singleton", OR: [{ vapidPublicKey: null }, { vapidPrivateKey: null }] },
    data: { vapidPublicKey: publicKey, vapidPrivateKey: privateKey },
  });
}

async function getPushKeys() {
  const settings = await prisma.serverSettings.findUnique({
    where: { id: "singleton" },
    select: { pushEnabled: true, vapidPublicKey: true, vapidPrivateKey: true },
  });
  if (!settings?.pushEnabled || !settings.vapidPublicKey || !settings.vapidPrivateKey) return null;
  return { publicKey: settings.vapidPublicKey, privateKey: settings.vapidPrivateKey };
}

/** Oeffentlicher Schluessel fuer den Browser; null, wenn Push abgeschaltet ist. */
export async function getPushPublicKey() {
  return (await getPushKeys())?.publicKey ?? null;
}

/** Kontaktangabe fuer die Push-Dienste: die App-Adresse, sonst das Repository. */
function vapidSubject() {
  const url = process.env.NEXT_PUBLIC_APP_URL ?? "";
  return /^https:\/\/(?!localhost)/.test(url) ? url : packageJson.repository.url.replace(/^git\+/, "").replace(/\.git$/, "");
}

/**
 * Schickt eine Nachricht an die uebergebenen Geraete. Wirft nie; Rueckgabe:
 * Personen, bei denen mindestens ein Geraet angenommen wurde. Abgemeldete
 * Geraete (404/410) werden geloescht.
 */
export async function sendPushToDevices(devices: PushTarget[], payload: PushPayload): Promise<string[]> {
  if (devices.length === 0) return [];
  try {
    const keys = await getPushKeys();
    if (!keys) return [];

    const body = payload.body.replace(/\n{2,}/g, "\n").trim();
    const message = JSON.stringify({
      ...payload,
      title: payload.title.slice(0, 200),
      body: body.length > MAX_BODY_LENGTH ? `${body.slice(0, MAX_BODY_LENGTH - 1)}…` : body,
    });

    const reached = new Set<string>();
    const gone: string[] = [];
    await Promise.all(
      devices.map(async (device) => {
        try {
          await webpush.sendNotification(
            { endpoint: device.endpoint, keys: { p256dh: device.p256dh, auth: device.auth } },
            message,
            {
              vapidDetails: { subject: vapidSubject(), ...keys },
              TTL: TTL_SECONDS,
              timeout: SEND_TIMEOUT_MS,
            }
          );
          reached.add(device.userId);
        } catch (error) {
          const status = (error as { statusCode?: number }).statusCode;
          if (status === 404 || status === 410) gone.push(device.id);
          // Die Geraeteadresse ist ein Geheimnis und gehoert nicht ins Protokoll.
          else console.error("[push] Versand fehlgeschlagen:", status ?? (error as Error).message);
        }
      })
    );
    if (gone.length > 0) await prisma.pushSubscription.deleteMany({ where: { id: { in: gone } } });
    return [...reached];
  } catch (error) {
    console.error("[push] Versand fehlgeschlagen:", (error as Error).message);
    return [];
  }
}

/** Wie sendPushToDevices, an alle Geraete der Personen. */
export async function sendPush(userIds: string[], payload: PushPayload): Promise<string[]> {
  try {
    if (!(await getPushKeys())) return [];
    const devices = await prisma.pushSubscription.findMany({ where: { userId: { in: userIds } } });
    return await sendPushToDevices(devices, payload);
  } catch (error) {
    console.error("[push] Versand fehlgeschlagen:", (error as Error).message);
    return [];
  }
}

/** Grobe Geraetebezeichnung fuer die eigene Geraeteliste, z. B. "Android · Chrome". */
export function describeDevice(userAgent: string, isTouchMac: boolean) {
  const system = isTouchMac || /iPad/.test(userAgent)
    ? "iPad"
    : /iPhone|iPod/.test(userAgent)
      ? "iPhone"
      : /Android/.test(userAgent)
        ? "Android"
        : /Windows/.test(userAgent)
          ? "Windows"
          : /Macintosh/.test(userAgent)
            ? "Mac"
            : /Linux|CrOS/.test(userAgent)
              ? "Linux"
              : "?";
  const browser = /Edg/.test(userAgent)
    ? "Edge"
    : /SamsungBrowser/.test(userAgent)
      ? "Samsung Internet"
      : /Firefox|FxiOS/.test(userAgent)
        ? "Firefox"
        : /Chrome|CriOS/.test(userAgent)
          ? "Chrome"
          : /Safari|AppleWebKit/.test(userAgent)
            ? "Safari"
            : "?";
  return `${system} · ${browser}`;
}
