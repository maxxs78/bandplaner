import { cache } from "react";
import { prisma } from "@/lib/prisma";
import { getServerSettings } from "@/lib/server-settings";
import packageJson from "../../package.json";

/**
 * Update-Pruefung fuer den Admin-Bereich: liest die oeffentliche Release-Liste
 * des Repositorys bei GitHub und vergleicht sie mit der installierten Version.
 * Uebertragen wird nichts ausser der Anfrage selbst (kein Konto, keine
 * Banddaten, neutraler User-Agent). Das Ergebnis wird in ServerSettings
 * zwischengespeichert, damit nicht jeder Seitenaufruf GitHub fragt.
 */

export const CURRENT_VERSION: string = packageJson.version;

/** Automatische Pruefung hoechstens so oft. */
const AUTO_CHECK_INTERVAL_MS = 12 * 60 * 60 * 1000;
/** Nach einem Fehlschlag (z. B. Server ohne Internet) automatisch erst wieder nach 1 h. */
const AUTO_RETRY_AFTER_FAILURE_MS = 60 * 60 * 1000;
const MAX_NOTES_LENGTH = 20_000;

let lastFailedAttempt = 0;

export type ReleaseInfo = {
  version: string;
  name: string;
  url: string;
  publishedAt: string | null;
  notes: string;
};

export type UpdateCheckResult = {
  latestVersion: string | null;
  /** Neuere Versionen als die installierte, neueste zuerst. */
  newer: ReleaseInfo[];
  releasesUrl: string;
};

export type UpdateStatus = {
  currentVersion: string;
  enabled: boolean;
  checkedAt: Date | null;
  result: UpdateCheckResult | null;
  /** Fehler der gerade ausgefuehrten Pruefung (nicht gespeichert). */
  error?: "network" | "invalid";
};

/** "owner/name" aus package.json -> repository.url (auch fuer Forks richtig). */
export function repositorySlug(): string {
  const match = packageJson.repository.url.match(/github\.com[/:]([^/]+\/[^/.]+)/);
  return match ? match[1] : "maxxs78/bandplaner";
}

/** "v1.5.0" / "1.5.0" -> [1, 5, 0]; null bei anderen Formaten (z. B. "1.6.0-beta"). */
export function parseVersion(value: string): [number, number, number] | null {
  const match = value.trim().match(/^v?(\d+)\.(\d+)\.(\d+)$/);
  return match ? [Number(match[1]), Number(match[2]), Number(match[3])] : null;
}

export function compareVersions(a: string, b: string): number {
  const pa = parseVersion(a);
  const pb = parseVersion(b);
  if (!pa || !pb) return 0;
  for (let i = 0; i < 3; i++) {
    if (pa[i] !== pb[i]) return pa[i] - pb[i];
  }
  return 0;
}

type GitHubRelease = {
  tag_name?: unknown;
  name?: unknown;
  html_url?: unknown;
  published_at?: unknown;
  body?: unknown;
  draft?: unknown;
  prerelease?: unknown;
};

/** Wertet die Antwort von GET /repos/{slug}/releases aus. */
export function evaluateReleases(data: unknown, currentVersion: string, slug: string): UpdateCheckResult {
  if (!Array.isArray(data)) throw new Error("invalid");
  const releases: ReleaseInfo[] = [];
  for (const raw of data as GitHubRelease[]) {
    if (raw.draft === true || raw.prerelease === true) continue;
    if (typeof raw.tag_name !== "string" || !parseVersion(raw.tag_name)) continue;
    const version = raw.tag_name.replace(/^v/, "");
    const htmlUrl = typeof raw.html_url === "string" ? raw.html_url : "";
    releases.push({
      version,
      name: typeof raw.name === "string" && raw.name.trim() ? raw.name : `v${version}`,
      // Nur Links zu GitHub uebernehmen.
      url: htmlUrl.startsWith("https://github.com/") ? htmlUrl : `https://github.com/${slug}/releases`,
      publishedAt: typeof raw.published_at === "string" ? raw.published_at : null,
      notes: typeof raw.body === "string" ? raw.body.slice(0, MAX_NOTES_LENGTH) : "",
    });
  }
  releases.sort((a, b) => compareVersions(b.version, a.version));
  return {
    latestVersion: releases[0]?.version ?? null,
    newer: releases.filter((r) => compareVersions(r.version, currentVersion) > 0),
    releasesUrl: `https://github.com/${slug}/releases`,
  };
}

function parseStoredResult(raw: string | null): UpdateCheckResult | null {
  if (!raw) return null;
  try {
    const data = JSON.parse(raw) as UpdateCheckResult;
    if (!Array.isArray(data.newer)) return null;
    // Nach einem Update ist die installierte Version neuer: neu filtern.
    return { ...data, newer: data.newer.filter((r) => compareVersions(r.version, CURRENT_VERSION) > 0) };
  } catch {
    return null;
  }
}

async function fetchReleases(): Promise<UpdateCheckResult> {
  const slug = repositorySlug();
  const res = await fetch(`https://api.github.com/repos/${slug}/releases?per_page=30`, {
    headers: {
      Accept: "application/vnd.github+json",
      "User-Agent": "Bandplaner-update-check",
    },
    signal: AbortSignal.timeout(8000),
    cache: "no-store",
  });
  if (!res.ok) throw new Error("network");
  return evaluateReleases(await res.json(), CURRENT_VERSION, slug);
}

/** Fragt GitHub jetzt und speichert das Ergebnis. */
export async function runUpdateCheck(): Promise<UpdateStatus> {
  const settings = await getServerSettings();
  try {
    const result = await fetchReleases();
    const checkedAt = new Date();
    await prisma.serverSettings.update({
      where: { id: "singleton" },
      data: { updateCheckedAt: checkedAt, updateCheckResult: JSON.stringify(result) },
    });
    return { currentVersion: CURRENT_VERSION, enabled: settings.updateCheckEnabled, checkedAt, result };
  } catch (err) {
    lastFailedAttempt = Date.now();
    const error = err instanceof Error && err.message === "invalid" ? "invalid" : "network";
    if (error === "network") console.warn("Update-Pruefung fehlgeschlagen:", err);
    return {
      currentVersion: CURRENT_VERSION,
      enabled: settings.updateCheckEnabled,
      checkedAt: settings.updateCheckedAt,
      result: parseStoredResult(settings.updateCheckResult),
      error,
    };
  }
}

/**
 * Gespeicherter Stand; bei eingeschalteter automatischer Pruefung (und
 * allowAutoCheck) wird GitHub gefragt, wenn der letzte Stand aelter als 12
 * Stunden ist. Pro Anfrage zwischengespeichert (Layout + Seite fragen nur einmal).
 */
export const getUpdateStatus = cache(async (allowAutoCheck: boolean): Promise<UpdateStatus> => {
  const settings = await getServerSettings();
  const stale =
    !settings.updateCheckedAt || Date.now() - settings.updateCheckedAt.getTime() > AUTO_CHECK_INTERVAL_MS;
  const backingOff = Date.now() - lastFailedAttempt < AUTO_RETRY_AFTER_FAILURE_MS;
  if (allowAutoCheck && settings.updateCheckEnabled && stale && !backingOff) {
    return runUpdateCheck();
  }
  return {
    currentVersion: CURRENT_VERSION,
    enabled: settings.updateCheckEnabled,
    checkedAt: settings.updateCheckedAt,
    result: parseStoredResult(settings.updateCheckResult),
  };
});
