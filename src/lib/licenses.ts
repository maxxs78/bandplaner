import { access, readFile } from "fs/promises";
import path from "path";
import { hasHighSoundPack } from "@/lib/sound-pack";

export type LicensedPackage = {
  name: string;
  version: string | null;
  license: string;
  author: string | null;
  url: string;
  /** Dateiname unter /vendor/licenses/, Pfad oder ganze Adresse; null = das Paket liegt ohne Lizenztext vor. */
  textFile: string | null;
  /** Lizenzen der darin enthaltenen Fremdpakete. */
  noticesFile?: string;
};

/**
 * Pakete, die auf der Lizenzseite einzeln mit ihrem Zweck stehen. Der Schluessel
 * ist zugleich der Uebersetzungsschluessel unter "licenses.purposes".
 */
const FEATURED_PACKAGES = {
  soundtouch: "@soundtouchjs/audio-worklet",
  beatDetector: "web-audio-beat-detector",
  chordRecognition: "chord-recognition",
  mp3Encoder: "wasm-media-encoders",
  onnxRuntime: "onnxruntime-web",
  piper: "@diffusionstudio/piper-wasm",
  leaflet: "leaflet",
} as const;

export type FeaturedKey = keyof typeof FEATURED_PACKAGES | "lame" | "demucs" | "espeak" | "geist";

const ALPHATAB = "@coderline/alphatab";

/**
 * Teile, die mit alphaTab kommen, aber eigene Lizenzen haben. "file" ist die
 * ausgelieferte Datei: Aufgefuehrt wird nur, was die Installation enthaelt.
 */
const SCORE_ASSETS = {
  bravura: {
    file: "font/Bravura.woff2",
    pkg: {
      name: "Bravura",
      version: null,
      license: "OFL-1.1",
      author: "Steinberg Media Technologies GmbH",
      url: "https://github.com/steinbergmedia/bravura",
      textFile: "/vendor/alphatab/font/Bravura-OFL.txt",
    },
  },
  sonivox: {
    file: "soundfont/sonivox.sf3",
    pkg: {
      name: "SONiVOX EAS",
      version: null,
      license: "Apache-2.0",
      author: "Sonic Network Inc.",
      url: "https://android.googlesource.com/platform/external/sonivox/",
      textFile: "/vendor/alphatab/soundfont/sonivox-LICENSE.txt",
    },
  },
  generalUser: {
    file: "soundfont/default.sf3",
    pkg: {
      name: "GeneralUser GS",
      version: "2.0.3",
      license: "GeneralUser GS License v2.0",
      author: "S. Christian Collins",
      // Nur auf die Website: Direkte Links auf seine Downloads untersagt der Autor.
      url: "https://www.schristiancollins.com",
      textFile: "/vendor/alphatab/soundfont/default-LICENSE.txt",
    },
  },
} satisfies Record<string, { file: string; pkg: LicensedPackage }>;

/** Kommt nicht mit der Installation, sondern auf Wunsch der Server-Administration. */
const ALEX_GM: LicensedPackage = {
  name: "Alex's GM",
  version: "1.3",
  license: "CC-BY-3.0",
  author: "Alex Beneventi",
  url: "https://musical-artifacts.com/artifacts/1390",
  textFile: "https://creativecommons.org/licenses/by/3.0/",
};

export type ScoreLicenseKey = "alphatab" | "alexGm" | keyof typeof SCORE_ASSETS;

/** Steckt in wasm-media-encoders, das LAME in seiner Lizenzangabe nicht nennt. */
const LAME: LicensedPackage = {
  name: "LAME",
  version: "3.100",
  license: "LGPL-2.0-or-later",
  author: "The LAME Project",
  // Genau der Stand, aus dem die ausgelieferte mp3.wasm gebaut ist.
  url: "https://github.com/arseneyr/lame/tree/98db548e8e851defbba3184125ce10725355c332",
  textFile: "/vendor/wasm-media-encoders/LAME-LICENSE.txt",
};

/** Uebernommener Rechenweg in public/workers/stem-separator.js, ohne Modelldaten. */
const DEMUCS: LicensedPackage = {
  name: "Demucs, demucs-web",
  version: null,
  license: "MIT",
  author: "Meta Platforms, Inc., timcsy",
  url: "https://github.com/adefossez/demucs",
  textFile: "/workers/stem-separator-LICENSE.txt",
};

/** Angaben, die onnxruntime-web nicht im Paket mitliefert (siehe copy-browser-packages.mjs). */
const ONNX_RUNTIME = {
  author: "Microsoft Corporation",
  textFile: "/vendor/onnxruntime-web/ONNXRUNTIME-LICENSE.txt",
  noticesFile: "/vendor/onnxruntime-web/ONNXRUNTIME-ThirdPartyNotices.txt",
};

/** Das Paket nennt nur die MIT-Lizenz und liefert keine Lizenztexte mit. */
const PIPER = {
  author: "Michael Hansen",
  license: "MIT",
  textFile: "/vendor/piper-wasm/PIPER-PHONEMIZE-LICENSE.txt",
};

/** Steckt in piper-wasm: Programm in der .wasm-, Aussprachedaten in der .data-Datei. */
const ESPEAK: LicensedPackage = {
  name: "eSpeak NG",
  version: null,
  license: "GPL-3.0-or-later",
  author: "Jonathan Duddington, Reece H. Dunn",
  // Aus diesem Quellcode ist die ausgelieferte Datei nach Angabe des Pakets gebaut.
  url: "https://github.com/rhasspy/espeak-ng",
  textFile: "/vendor/piper-wasm/ESPEAK-NG-LICENSE.txt",
};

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
    if (!pkg) continue;
    if (key === "onnxRuntime") Object.assign(pkg, ONNX_RUNTIME);
    if (key === "piper") Object.assign(pkg, PIPER);
    featured.push({ key: key as FeaturedKey, pkg });
    if (key === "piper") featured.push({ key: "espeak", pkg: ESPEAK });
    if (key === "onnxRuntime") featured.push({ key: "demucs", pkg: DEMUCS });
    if (key === "mp3Encoder") featured.push({ key: "lame", pkg: LAME });
  }
  featured.push({ key: "geist", pkg: GEIST });

  const score: { key: ScoreLicenseKey; pkg: LicensedPackage }[] = [];
  const alphaTab = packages.find((p) => p.name === ALPHATAB);
  if (alphaTab) score.push({ key: "alphatab", pkg: alphaTab });
  for (const [key, { file, pkg }] of Object.entries(SCORE_ASSETS)) {
    try {
      await access(path.join(process.cwd(), "public", "vendor", "alphatab", file));
      score.push({ key: key as ScoreLicenseKey, pkg });
    } catch {
      // Nicht ausgeliefert, also auch nicht nennen.
    }
  }

  if (await hasHighSoundPack()) score.push({ key: "alexGm", pkg: ALEX_GM });

  const listed = [...featured, ...score].map((entry) => entry.pkg);
  return { featured, score, others: packages.filter((p) => !listed.includes(p)) };
}
