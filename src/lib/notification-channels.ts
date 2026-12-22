import { isMailConfigured } from "@/lib/mail";
import { getPushPublicKey } from "@/lib/push";

/** Gibt es auf diesem Server ueberhaupt einen Weg, jemanden zu benachrichtigen? */
export async function hasNotificationChannel() {
  return isMailConfigured() || (await getPushPublicKey()) !== null;
}
