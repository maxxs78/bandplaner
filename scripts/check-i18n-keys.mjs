/**
 * Vergleicht alle Sprachdateien in src/messages/ mit de.json auf fehlende
 * oder verwaiste Keys. de.json gilt als Referenzsprache (dort wird zuerst
 * geschrieben, siehe AGENTS.md-Konvention der i18n-Arbeit) - fehlt ein Key in
 * einer anderen Sprache, ist die Übersetzung vergessen worden; existiert er
 * nur dort, ist er verwaist (z. B. nach dem Entfernen eines Keys in nur einer
 * Datei).
 *
 * Manuell ausfuehren: node scripts/check-i18n-keys.mjs
 */
import { readFileSync, readdirSync } from "fs";
import path from "path";
import { fileURLToPath } from "url";

const root = path.dirname(fileURLToPath(new URL("../package.json", import.meta.url)));
const messagesDir = path.join(root, "src", "messages");
const referenceLocale = "de";

function loadMessages(locale) {
  const filePath = path.join(messagesDir, `${locale}.json`);
  return JSON.parse(readFileSync(filePath, "utf8"));
}

/** Flacht ein verschachteltes Nachrichtenobjekt zu einer Liste von Punkt-Pfaden ab. */
function flattenKeys(obj, prefix = "") {
  const keys = [];
  for (const [key, value] of Object.entries(obj)) {
    const fullKey = prefix ? `${prefix}.${key}` : key;
    if (value !== null && typeof value === "object" && !Array.isArray(value)) {
      keys.push(...flattenKeys(value, fullKey));
    } else {
      keys.push(fullKey);
    }
  }
  return keys;
}

const reference = new Set(flattenKeys(loadMessages(referenceLocale)));
const locales = readdirSync(messagesDir)
  .filter((file) => file.endsWith(".json"))
  .map((file) => file.slice(0, -".json".length))
  .filter((locale) => locale !== referenceLocale)
  .sort();

let failed = false;

for (const locale of locales) {
  const keys = new Set(flattenKeys(loadMessages(locale)));
  const missing = [...reference].filter((key) => !keys.has(key)).sort();
  const orphaned = [...keys].filter((key) => !reference.has(key)).sort();

  if (missing.length === 0 && orphaned.length === 0) {
    console.log(`[check-i18n-keys] OK - ${locale}.json: alle ${reference.size} Keys aus ${referenceLocale}.json vorhanden.`);
    continue;
  }

  failed = true;
  if (missing.length > 0) {
    console.error(`[check-i18n-keys] Fehlend in ${locale}.json (${missing.length}):`);
    for (const key of missing) console.error(`  - ${key}`);
  }
  if (orphaned.length > 0) {
    console.error(`[check-i18n-keys] Verwaist in ${locale}.json, fehlen in ${referenceLocale}.json (${orphaned.length}):`);
    for (const key of orphaned) console.error(`  - ${key}`);
  }
}

process.exit(failed ? 1 : 0);
