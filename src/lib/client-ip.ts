import { isIP } from "net";
import { headers } from "next/headers";

/**
 * Client-Adresse aus X-Forwarded-For, von rechts gezaehlt: Jeder Proxy haengt
 * die Adresse an, von der er die Anfrage bekommen hat. Bei einem Proxy ist also
 * der letzte Eintrag verlaesslich, alles links davon kann der Client selbst
 * mitgeschickt haben. null = nicht verlaesslich bestimmbar.
 */
export function clientIpFromHeader(forwardedFor: string | null, proxyCount: number): string | null {
  if (!forwardedFor || proxyCount < 1) return null;
  const entry = forwardedFor.split(",").at(-proxyCount)?.trim();
  if (!entry || !isIP(entry)) return null;
  // Zonen-Kennung (fe80::1%eth0) weglassen, IPv4 in IPv6-Schreibweise (::ffff:1.2.3.4) vereinheitlichen.
  const address = entry.split("%")[0]!.toLowerCase();
  const mapped = address.startsWith("::ffff:") ? address.slice(7) : "";
  return isIP(mapped) === 4 ? mapped : address;
}

/** Anzahl eigener Proxys vor der App (TRUSTED_PROXY_COUNT); Standard 1, 0 = keine IP-Adressen erfassen. */
export function trustedProxyCount(value = process.env.TRUSTED_PROXY_COUNT): number {
  return value && /^\d+$/.test(value.trim()) ? Number(value) : 1;
}

/**
 * Next.js traegt die Adresse der Verbindung nur ein, wenn der Header fehlt; ein
 * mitgeschickter Header kommt unveraendert an. Wer den App-Port am Proxy vorbei
 * erreicht, kann die Adresse deshalb faelschen - sie ist ein Hinweis, kein
 * Beweis, und darf nie ueber Zugriff entscheiden.
 */
export async function getClientIp(): Promise<string | null> {
  return clientIpFromHeader((await headers()).get("x-forwarded-for"), trustedProxyCount());
}
