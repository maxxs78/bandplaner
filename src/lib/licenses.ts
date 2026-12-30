import { readFile } from "fs/promises";
import path from "path";

export type LicensedPackage = {
  name: string;
  version: string | null;
  license: string;
  author: string | null;
  url: string;
  /** Dateiname unter /vendor/licenses/, null = das Paket liegt ohne Lizenztext vor. */
  textFile: string | null;
};

/**
 * Pakete, die auf der Lizenzseite einzeln mit ihrem Zweck stehen. Der Schluessel
 * ist zugleich der Uebersetzungsschluessel unter "licenses.purposes".
 */
const FEATURED_PACKAGES = {
  soundtouch: "@soundtouchjs/audio-worklet",
  beatDetector: "web-audio-beat-detector",
  chordRecognition: "chord-recognition",
  leaflet: "leaflet",
} as const;

export type FeaturedKey = keyof typeof FEATURED_PACKAGES | "geist";

/** Schriften kommen ueber next/font und stehen deshalb nicht in der Paketliste. */
const GEIST: LicensedPackage = {
  name: "Geist, Geist Mono",
  version: null,
  license: "OFL-1.1",
  author: "Vercel, basement.studio",
  url: "https://github.com/vercel/geist-font",
  textFile: null,
};

/** Liste aus scripts/collect-licenses.mjs (postinstall). Leer, falls sie fehlt. */
export async function getLicenses() {
  let packages: LicensedPackage[] = [];
  try {
    const file = path.join(process.cwd(), "public", "vendor", "licenses", "packages.json");
    packages = JSON.parse(await readFile(file, "utf8"));
  } catch {
    // Ohne postinstall fehlt die Liste - die Seite weist darauf hin.
  }
  const featured: { key: FeaturedKey; pkg: LicensedPackage }[] = [];
  for (const [key, name] of Object.entries(FEATURED_PACKAGES)) {
    const pkg = packages.find((p) => p.name === name);
    if (pkg) featured.push({ key: key as FeaturedKey, pkg });
  }
  featured.push({ key: "geist", pkg: GEIST });
  return { featured, others: packages.filter((p) => !featured.some((f) => f.pkg === p)) };
}
