import { createFormatter, createTranslator } from "next-intl";
import type { getTranslations, getFormatter } from "next-intl/server";
import { prisma } from "@/lib/prisma";
import { sendMail } from "@/lib/mail";
import { sendPush } from "@/lib/push";
import { isGuestAccessExpired } from "@/lib/guest-access";
import { getEnabledFeatures } from "@/lib/features";
import { notificationEvents, type NotificationEvent } from "@/lib/notification-events";
import { isLocale, defaultLocale, type Locale } from "@/i18n/config";
import { appUrl } from "@/lib/app-url";

export { notificationEvents };
export type { NotificationEvent };

type MessageBuilder = (
  t: Awaited<ReturnType<typeof getTranslations>>,
  format: Awaited<ReturnType<typeof getFormatter>>
) => { subject: string; body: string };

/**
 * Gemeinsamer Versandweg fuer alle Benachrichtigungen. Prueft zentral, ob das
 * Kommunikationsmodul der Band ueberhaupt aktiv ist - damit kann keine
 * Aufrufstelle das versehentlich umgehen. Empfaenger sind nur Mitglieder mit
 * passendem Schalter; Gaeste mit abgelaufenem Zugriff und die ausloesende
 * Person selbst fallen raus. Betreff/Text werden je Empfaenger-Sprache neu
 * gerendert (gruppiert nach Sprache, damit nicht pro Person einzeln versendet
 * werden muss). Fehler werden geschluckt: eine fehlgeschlagene Benachrichtigung
 * darf die ausloesende Aktion nie abbrechen. Rueckgabe: Personen, deren
 * Nachricht per E-Mail oder Push angenommen wurde.
 *
 * Bewusst createTranslator statt getTranslations: Der Erinnerungslauf ruft dies
 * ausserhalb einer Anfrage auf, wo next-intl/server nicht zur Verfuegung steht.
 */
async function dispatch(options: {
  bandId: string;
  event: NotificationEvent;
  userIds?: string[];
  excludeUserId?: string;
  namespace: string;
  buildMessage: MessageBuilder;
  path?: string;
}): Promise<string[]> {
  try {
    const band = await prisma.band.findUnique({
      where: { id: options.bandId },
      select: {
        name: true,
        equipmentEnabled: true,
        packlistsEnabled: true,
        financeEnabled: true,
        communicationEnabled: true,
        mediaPlayerEnabled: true,
        keyDetectionEnabled: true,
        locationsEnabled: true,
        rehearsalTrackingEnabled: true,
        metronomeEnabled: true,
        scoreViewerEnabled: true,
        chatEnabled: true,
        datePollsEnabled: true,
      },
    });
    if (!band || !getEnabledFeatures(band).communication) return [];

    const memberships = await prisma.membership.findMany({
      where: {
        bandId: options.bandId,
        [notificationEvents[options.event]]: true,
        // Ein gemeinsamer Filter: zwei getrennte userId-Eintraege wuerden sich
        // ueberschreiben und die Mail ginge an die ganze Band.
        userId: {
          ...(options.userIds ? { in: options.userIds } : {}),
          ...(options.excludeUserId ? { not: options.excludeUserId } : {}),
        },
      },
      include: { user: { select: { email: true, locale: true } } },
    });

    const recipients = memberships.filter((m) => !isGuestAccessExpired(m));
    if (recipients.length === 0) return [];

    const byLocale = new Map<Locale, { userId: string; email: string }[]>();
    for (const m of recipients) {
      const locale = isLocale(m.user.locale) ? m.user.locale : defaultLocale;
      const list = byLocale.get(locale) ?? [];
      list.push({ userId: m.userId, email: m.user.email });
      byLocale.set(locale, list);
    }

    const link = options.path ? `\n\n${appUrl(options.path)}` : "";

    const reached = await Promise.all(
      Array.from(byLocale.entries()).map(async ([locale, people]) => {
        const messages = (await import(`../messages/${locale}.json`)).default;
        const t = createTranslator({ locale, messages, namespace: options.namespace }) as Awaited<
          ReturnType<typeof getTranslations>
        >;
        const tCommon = createTranslator({ locale, messages, namespace: "notifications" });
        const format = createFormatter({
          locale,
          timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        });
        const { subject, body } = options.buildMessage(t, format);
        const title = `[${band.name}] ${subject}`;
        const userIds = people.map((p) => p.userId);
        // Beide Wege werfen nie - faellt einer aus, kommt der andere trotzdem an.
        const [mailAccepted, pushReached] = await Promise.all([
          sendMail({
            to: people.map((p) => p.email),
            subject: title,
            text: `${body}${link}\n\n${tCommon("unsubscribeHint")}\n${appUrl("/profile")}\n`,
          }),
          sendPush(userIds, { title, body, path: options.path ?? "/" }),
        ]);
        return mailAccepted ? userIds : pushReached;
      })
    );
    return reached.flat();
  } catch (error) {
    console.error("[notifications] Versand fehlgeschlagen:", error);
    return [];
  }
}

/** Benachrichtigt alle passend eingestellten Mitglieder der Band. */
export async function notifyBand(options: {
  bandId: string;
  event: NotificationEvent;
  excludeUserId?: string;
  namespace: string;
  buildMessage: MessageBuilder;
  path?: string;
}) {
  await dispatch(options);
}

/** Wie notifyBand, aber gezielt an einzelne Personen (z. B. eigene Gagen). */
export async function notifyUsers(options: {
  bandId: string;
  userIds: string[];
  event: NotificationEvent;
  excludeUserId?: string;
  namespace: string;
  buildMessage: MessageBuilder;
  path?: string;
}) {
  if (options.userIds.length === 0) return [];
  return dispatch(options);
}
