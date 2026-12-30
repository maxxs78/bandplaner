/**
 * Kopiert Dateien aus node_modules nach public/, die der Browser als eigene
 * Datei ueber eine URL laden muss (AudioWorklets, spaeter auch WASM, Schriften
 * und Klangpakete) und die sich deshalb nicht wie normaler Anwendungscode
 * importieren/bundeln lassen.
 *
 * Laeuft als postinstall, damit die Dateien zur installierten Paketversion
 * passen, statt Kopien im Repository zu pflegen, die still veralten koennen.
 *
 * Neues Paket: Eintrag unten ergaenzen, Ziel unter public/vendor/<paket>/ - der
 * Ordner ist in .gitignore und Dockerfile bereits beruecksichtigt. Lizenzdateien
 * des Pakets werden immer mitkopiert.
 */
import { copyFile, mkdir, readdir } from "fs/promises";
import path from "path";
import { fileURLToPath } from "url";

const PACKAGES = [
  {
    name: "@soundtouchjs/audio-worklet",
    files: [".dist/soundtouch-processor.js"],
    target: "audio-worklet",
    // Ohne die Datei bleibt nur der Uebungsmodus unbenutzbar.
  },
  {
    // Unveraendert ausliefern: MPL-2.0, und das Logo im Notenbild muss sichtbar bleiben.
    name: "@coderline/alphatab",
    files: [
      "dist/alphaTab.min.js",
      "dist/font/Bravura.woff2",
      "dist/font/Bravura.woff",
      "dist/font/Bravura.otf",
      "dist/font/Bravura-OFL.txt",
      "dist/soundfont/sonivox.sf3",
      "dist/soundfont/sonivox-LICENSE.txt",
      "dist/soundfont/default.sf3",
      "dist/soundfont/default-LICENSE.txt",
    ],
    base: "dist",
    target: "vendor/alphatab",
  },
];

const root = path.dirname(fileURLToPath(new URL("../package.json", import.meta.url)));

// Mit "base" bleiben die Unterordner darunter erhalten, sonst landet alles direkt im Ziel.
for (const { name, files, target, base } of PACKAGES) {
  const sourceDir = path.join(root, "node_modules", name);
  const targetDir = path.join(root, "public", target);
  try {
    await mkdir(targetDir, { recursive: true });
    const licenses = (await readdir(sourceDir)).filter((f) => /^(licen[cs]e|copying|notice)([.-].*)?$/i.test(f));
    for (const file of [...files, ...licenses]) {
      const relative = base && file.startsWith(`${base}/`) ? file.slice(base.length + 1) : path.basename(file);
      await mkdir(path.dirname(path.join(targetDir, relative)), { recursive: true });
      await copyFile(path.join(sourceDir, file), path.join(targetDir, relative));
    }
    console.log(`[copy-browser-packages] ${name} nach public/${target}/ kopiert`);
  } catch (error) {
    // Nicht fatal: Installation und Build sollen deswegen nicht scheitern.
    console.warn(`[copy-browser-packages] ${name}: Kopieren fehlgeschlagen:`, error.message);
  }
}
