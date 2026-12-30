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
];

const root = path.dirname(fileURLToPath(new URL("../package.json", import.meta.url)));

for (const { name, files, target } of PACKAGES) {
  const sourceDir = path.join(root, "node_modules", name);
  const targetDir = path.join(root, "public", target);
  try {
    await mkdir(targetDir, { recursive: true });
    const licenses = (await readdir(sourceDir)).filter((f) => /^(licen[cs]e|copying|notice)([.-].*)?$/i.test(f));
    for (const file of [...files, ...licenses]) {
      await copyFile(path.join(sourceDir, file), path.join(targetDir, path.basename(file)));
    }
    console.log(`[copy-browser-packages] ${name} nach public/${target}/ kopiert`);
  } catch (error) {
    // Nicht fatal: Installation und Build sollen deswegen nicht scheitern.
    console.warn(`[copy-browser-packages] ${name}: Kopieren fehlgeschlagen:`, error.message);
  }
}
