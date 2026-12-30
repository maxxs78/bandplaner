import { createHash } from "crypto";
import { createWriteStream } from "fs";
import { mkdir, rename, rm, stat } from "fs/promises";
import path from "path";
import { Readable, Transform } from "stream";
import { pipeline } from "stream/promises";

/**
 * Klangpaket "Hohe Qualitaet" fuer die Notenanzeige. Es ist fuer das Image zu
 * gross; die Server-Administration laedt es einmalig nach storage/. In
 * Server-Backups fehlt es, weil es sich jederzeit neu laden laesst.
 */
const FILE_NAME = "Alex-GM.v1.3.sf3";
export const HIGH_SOUND_PACK_BYTES = 74_844_196;
const SHA256 = "c4d4e9d635da9987790764bb3da6e36ae060bc7fa446620913cfbc12c3485960";
/** Die Pruefsumme gilt fuer alle Quellen; die naechste ist nur dran, wenn die vorige ausfaellt. */
const SOURCES = [
  `https://github.com/maxxs78/bandplaner/releases/download/klangpaket-1/${FILE_NAME}`,
  `https://demo.alphatab.net/files/${FILE_NAME}`,
];
const TIMEOUT_MS = 30 * 60 * 1000;

const DIR = path.join(process.cwd(), "storage", "sound-packs");
export const HIGH_SOUND_PACK_FILE = path.join(DIR, FILE_NAME);

export type SoundPackStatus = {
  installed: boolean;
  /** Gesetzt, solange der Server laedt. */
  percent: number | null;
  failed: boolean;
};

// Im globalen Objekt, damit Seite und Server-Action denselben Stand sehen.
const store = globalThis as unknown as { soundPackJob?: { loaded: number; running: boolean; failed: boolean } };

export async function hasHighSoundPack(): Promise<boolean> {
  try {
    return (await stat(HIGH_SOUND_PACK_FILE)).size === HIGH_SOUND_PACK_BYTES;
  } catch {
    return false;
  }
}

export async function getSoundPackStatus(): Promise<SoundPackStatus> {
  const job = store.soundPackJob;
  return {
    installed: await hasHighSoundPack(),
    percent: job?.running ? Math.floor((job.loaded / HIGH_SOUND_PACK_BYTES) * 100) : null,
    failed: job?.failed ?? false,
  };
}

/**
 * Laedt im Hintergrund, damit kein Zeitlimit eines vorgeschalteten Servers
 * dazwischenkommt. false, wenn schon geladen wird.
 */
export function startSoundPackDownload(onInstalled: () => Promise<void>): boolean {
  if (store.soundPackJob?.running) return false;
  const job = { loaded: 0, running: true, failed: false };
  store.soundPackJob = job;
  void (async () => {
    try {
      await download((loaded) => (job.loaded = loaded));
      await onInstalled();
    } catch (e) {
      console.error("[sound-pack]", e);
      job.failed = !(await hasHighSoundPack());
    } finally {
      job.running = false;
    }
  })();
  return true;
}

export async function deleteSoundPack() {
  await rm(HIGH_SOUND_PACK_FILE, { force: true });
}

async function download(onLoaded: (bytes: number) => void) {
  await mkdir(DIR, { recursive: true });
  const partial = `${HIGH_SOUND_PACK_FILE}.part`;
  let lastError: unknown;
  for (const url of SOURCES) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS), cache: "no-store" });
      if (!response.ok || !response.body) throw new Error(`HTTP ${response.status}: ${url}`);
      const hash = createHash("sha256");
      let loaded = 0;
      const check = new Transform({
        transform(chunk: Buffer, _encoding, done) {
          loaded += chunk.length;
          if (loaded > HIGH_SOUND_PACK_BYTES) return done(new Error(`zu gross: ${url}`));
          hash.update(chunk);
          onLoaded(loaded);
          done(null, chunk);
        },
      });
      await pipeline(
        Readable.fromWeb(response.body as Parameters<typeof Readable.fromWeb>[0]),
        check,
        createWriteStream(partial)
      );
      if (hash.digest("hex") !== SHA256) throw new Error(`Pruefsumme falsch: ${url}`);
      await rename(partial, HIGH_SOUND_PACK_FILE);
      return;
    } catch (e) {
      lastError = e;
      await rm(partial, { force: true });
    }
  }
  throw lastError;
}
