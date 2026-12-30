/**
 * Erzeugt die Datengrundlage der Seite /licenses: eine Liste aller Pakete, die
 * im Betrieb verwendet werden (package-lock.json ohne reine Entwicklungspakete),
 * samt ihrer Lizenztexte.
 *
 *   public/vendor/licenses/packages.json   Liste
 *   public/vendor/licenses/<hash>.txt      Lizenztexte (gleiche nur einmal)
 *
 * Laeuft als postinstall, damit die Liste immer zu den installierten Versionen
 * passt. Mit "--check" (npm run check:licenses, auch in der CI) wird nichts
 * geschrieben, sondern abgebrochen, wenn ein Paket keine oder eine nicht
 * freigegebene Lizenz hat.
 */
import { createHash } from "node:crypto";
import { mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(new URL("../package.json", import.meta.url)));
const targetDir = path.join(root, "public", "vendor", "licenses");
const checkOnly = process.argv.includes("--check");

/** Lizenzen, die sich mit der AGPL-3.0 von Bandplaner vertragen. Neue erst nach Pruefung ergaenzen. */
const ALLOWED = new Set([
  "0BSD",
  "Apache-2.0",
  "BlueOak-1.0.0",
  "BSD-2-Clause",
  "BSD-3-Clause",
  "CC0-1.0",
  "CC-BY-4.0",
  "GPL-3.0",
  "GPL-3.0-or-later",
  "ISC",
  "LGPL-3.0-or-later",
  "MIT",
  "MIT-0",
  "MPL-2.0",
  "Unlicense",
]);

/** Einzelne Pakete, deren Lizenz sonst nicht freigegeben ist - mit Begruendung. */
const EXCEPTIONS = {
  // EPL-2.0. Gehoert zu Prisma Studio, das mit dem Prisma-Kommandozeilenprogramm
  // kommt. Bandplaner bindet es nicht ein.
  elkjs: "EPL-2.0",
};

/** Pakete ohne oder mit unvollstaendiger Lizenzangabe in ihrer package.json. */
const DECLARED = {
  // Quelle: beiliegende Lizenzdatei
  "chord-recognition": "GPL-3.0",
  // Die Angabe MIT verschweigt das enthaltene eSpeak NG.
  "@diffusionstudio/piper-wasm": "MIT AND GPL-3.0-or-later",
};

/** Einfache SPDX-Ausdruecke: "A OR B" braucht eine, "A AND B" alle Lizenzen. */
function isAllowed(expression) {
  const text = expression.replace(/[()]/g, "").trim();
  if (/\sOR\s/i.test(text)) return text.split(/\sOR\s/i).some((part) => isAllowed(part));
  return text.split(/\sAND\s/i).every((id) => ALLOWED.has(id.trim()));
}

function repositoryUrl(pkg) {
  const raw = typeof pkg.repository === "string" ? pkg.repository : pkg.repository?.url;
  if (raw) {
    const shorthand = /^(?:github:)?([\w.-]+\/[\w.-]+)$/.exec(raw);
    const url = shorthand
      ? `https://github.com/${shorthand[1]}`
      : raw
          .replace(/^git\+/, "")
          .replace(/^git:\/\//, "https://")
          .replace(/^(?:ssh:\/\/)?git@([^:/]+)[:/]/, "https://$1/")
          .replace(/\.git(?=$|#)/, "");
    if (/^https?:\/\//.test(url)) return url;
  }
  return `https://www.npmjs.com/package/${pkg.name}`;
}

async function readPackage(location) {
  const dir = path.join(root, location);
  let pkg;
  try {
    pkg = JSON.parse(await readFile(path.join(dir, "package.json"), "utf8"));
  } catch {
    return null; // z. B. Pakete fuer andere Betriebssysteme: nicht installiert
  }
  const legacy = Array.isArray(pkg.licenses) ? pkg.licenses.map((l) => l.type).join(" OR ") : undefined;
  const license = DECLARED[pkg.name] ?? (typeof pkg.license === "string" ? pkg.license : (pkg.license?.type ?? legacy));
  const files = (await readdir(dir)).filter((f) => /^(licen[cs]e|copying|notice)([.-].*)?$/i.test(f)).sort();
  const texts = await Promise.all(files.map((f) => readFile(path.join(dir, f), "utf8").catch(() => "")));
  const author = typeof pkg.author === "string" ? pkg.author : pkg.author?.name;
  return {
    name: pkg.name,
    version: pkg.version,
    license: license ?? null,
    author: author?.replace(/\s*[<(].*$/, "").trim() || null,
    url: repositoryUrl(pkg),
    text: texts.map((t) => t.trim()).filter(Boolean).join("\n\n----------\n\n"),
  };
}

const lock = JSON.parse(await readFile(path.join(root, "package-lock.json"), "utf8"));
const locations = Object.entries(lock.packages)
  .filter(([location, entry]) => location && !entry.dev && !entry.link)
  .map(([location]) => location);

const found = (await Promise.all(locations.map(readPackage))).filter(Boolean);
// Dasselbe Paket kann mehrfach in derselben Version installiert sein.
const packages = [...new Map(found.map((p) => [`${p.name}@${p.version}`, p])).values()].sort(
  (a, b) => a.name.localeCompare(b.name, "en") || a.version.localeCompare(b.version, "en")
);

const problems = packages.filter((p) => !p.license || !(EXCEPTIONS[p.name] === p.license || isAllowed(p.license)));
for (const p of problems) {
  console.error(`[licenses] ${p.name}@${p.version}: ${p.license ?? "keine Lizenzangabe"} ist nicht freigegeben`);
}

if (checkOnly) {
  if (packages.length === 0) {
    console.error("[licenses] Keine installierten Pakete gefunden - zuerst npm install ausfuehren.");
    process.exit(1);
  }
  if (problems.length > 0) {
    console.error("[licenses] Lizenz pruefen und in scripts/collect-licenses.mjs freigeben oder das Paket ersetzen.");
    process.exit(1);
  }
  console.log(`[licenses] ${packages.length} Pakete geprueft, alle Lizenzen freigegeben`);
} else {
  try {
    await rm(targetDir, { recursive: true, force: true });
    await mkdir(targetDir, { recursive: true });
    const written = new Map();
    const list = packages.map(({ text, ...rest }) => {
      if (!text) return { ...rest, textFile: null };
      const textFile = `${createHash("sha256").update(text).digest("hex").slice(0, 16)}.txt`;
      written.set(textFile, text);
      return { ...rest, textFile };
    });
    await Promise.all([...written].map(([file, text]) => writeFile(path.join(targetDir, file), `${text}\n`)));
    await writeFile(path.join(targetDir, "packages.json"), JSON.stringify(list));
    console.log(`[licenses] ${list.length} Pakete, ${written.size} Lizenztexte nach public/vendor/licenses/ geschrieben`);
  } catch (error) {
    // Nicht fatal: Installation und Build sollen nicht an der Lizenzseite scheitern.
    console.warn("[licenses] Lizenzliste konnte nicht geschrieben werden:", error.message);
  }
}
