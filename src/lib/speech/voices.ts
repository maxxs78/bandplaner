import { deleteEntries, deleteEntry, hasEntry, readEntry, writeEntry } from "@/lib/speech/store";

/**
 * Freie Piper-Stimmen fuer die Ansagen auf der Buehne. Der Browser laedt sie nach
 * einem Tipp direkt vom Anbieter. Fassung und Pruefsummen sind fest: Erst diese
 * Fassung stammt nicht mehr von einer eingeschraenkt nutzbaren Stimme ab.
 */
export const VOICE_LANGUAGES = ["de", "en"] as const;
export type VoiceLanguage = (typeof VOICE_LANGUAGES)[number];

const REVISION = "6992629d6fdfcf57cbf19cae34e747a532a390f6";
const PAGE = "https://huggingface.co/rhasspy/piper-voices";

type Voice = {
  language: VoiceLanguage;
  gender: "male" | "female";
  /** So heisst die Stimme in der Auswahl. */
  name: string;
  /** Name beim Anbieter, falls er abweicht. */
  originalName?: string;
  /** Lizenz der Aufnahmen, aus denen die Stimme entstand. */
  license: string;
  folder: string;
  files: { model: VoiceFile; config: VoiceFile };
};
type VoiceFile = { name: string; size: number; sha256: string };

export const VOICE_IDS = ["thorsten", "kerstin", "ljspeech", "bryce"] as const;
export type VoiceId = (typeof VOICE_IDS)[number];

export const VOICES: Record<VoiceId, Voice> = {
  thorsten: {
    language: "de",
    gender: "male",
    name: "Thorsten",
    license: "CC0-1.0",
    folder: "de/de_DE/thorsten/medium",
    files: {
      model: { name: "de_DE-thorsten-medium.onnx", size: 63221984, sha256: "fd270eb3d1ebf91d763f8a0f949b1b1bebdfefaea18c3aaf8577dd34536e064f" },
      config: { name: "de_DE-thorsten-medium.onnx.json", size: 6455, sha256: "e5bb7410dcbbcc0be6f4544f6bc66612b315ab5cb3099ec44bb46d860bc7cca9" },
    },
  },
  kerstin: {
    language: "de",
    gender: "female",
    name: "Kerstin",
    // Aus einer Grundstimme mit eigener Lizenz weiterentwickelt.
    license: "CC0-1.0; Hi-Fi TTS (NVIDIA): CC-BY-4.0",
    folder: "de/de_DE/kerstin/medium",
    files: {
      model: { name: "de_DE-kerstin-medium.onnx", size: 63221984, sha256: "c56d70475fb99248a20e60dafbcd107475e60d7e01deec18ba65201d288d015d" },
      config: { name: "de_DE-kerstin-medium.onnx.json", size: 6390, sha256: "cf620f4fa16400f7e49d16b08fda3979d50f12d245870c0657e3b2e7ebf05081" },
    },
  },
  ljspeech: {
    language: "en",
    gender: "female",
    name: "Emily",
    originalName: "LJ Speech",
    license: "Public Domain",
    folder: "en/en_US/ljspeech/medium",
    files: {
      model: { name: "en_US-ljspeech-medium.onnx", size: 63531379, sha256: "6f52a751e2349abe7a76735eb09dc1875298c77ea2342ffd2fef79ff81b87f22" },
      config: { name: "en_US-ljspeech-medium.onnx.json", size: 4972, sha256: "141d612cc0a95ed7efc1ca936b845c2364967f2e9217c5dbfcf69fc4d6c65860" },
    },
  },
  bryce: {
    language: "en",
    gender: "male",
    name: "Bryce",
    license: "Public Domain",
    folder: "en/en_US/bryce/medium",
    files: {
      model: { name: "en_US-bryce-medium.onnx", size: 63531379, sha256: "dc9caa6c313199ffb5ac698b6e542fa6cba388aeaf2731e25262e33b9810aef1" },
      config: { name: "en_US-bryce-medium.onnx.json", size: 4966, sha256: "7ceb1bc4af6d4e41b6d1edbb86c67e91e01eaa71f66db4cd0ae92ac704d415be" },
    },
  },
};

export const voicesOf = (language: VoiceLanguage) => VOICE_IDS.filter((id) => VOICES[id].language === language);

export const voicePage = (id: VoiceId) => `${PAGE}/tree/${REVISION}/${VOICES[id].folder}`;

const entryKey = (id: VoiceId) => `voice|${REVISION}|${VOICES[id].folder}`;

type StoredVoice = { model: ArrayBuffer; config: ArrayBuffer };

export const isVoiceStored = (id: VoiceId) => hasEntry(entryKey(id));
export const deleteVoice = (id: VoiceId) => deleteEntry(entryKey(id));
export const readVoice = (id: VoiceId) => readEntry<StoredVoice>(entryKey(id));

/** Laedt die Stimme vom Anbieter und legt sie im Browser ab; der Aufrufer hat vorher gefragt. */
export async function downloadVoice(id: VoiceId, signal: AbortSignal, onProgress: (share: number) => void) {
  const { folder, files } = VOICES[id];
  void navigator.storage?.persist?.().catch(() => {});
  const load = async ({ name, size, sha256 }: VoiceFile, onBytes?: (loaded: number) => void) => {
    const response = await fetch(`${PAGE}/resolve/${REVISION}/${folder}/${name}`, {
      signal,
      credentials: "omit",
      referrerPolicy: "no-referrer",
    });
    if (!response.ok || !response.body) throw new Error(`HTTP ${response.status}`);
    const parts: Uint8Array<ArrayBuffer>[] = [];
    let loaded = 0;
    const reader = response.body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      parts.push(value);
      onBytes?.((loaded += value.length));
    }
    const data = await new Blob(parts).arrayBuffer();
    // Ohne HTTPS stellt der Browser keine Pruefsummen bereit, dann zaehlt nur die Groesse.
    if (data.byteLength !== size || (crypto.subtle && (await digest(data)) !== sha256)) throw new Error(`checksum ${name}`);
    return data;
  };
  const config = await load(files.config);
  const model = await load(files.model, (loaded) => onProgress(loaded / files.model.size));
  const voice: StoredVoice = { model, config };
  await writeEntry(entryKey(id), voice);
  // Nicht mehr angebotene Stimmen sollen keinen Platz belegen.
  const offered = new Set(VOICE_IDS.map(entryKey));
  await deleteEntries((key) => key.startsWith("voice|") && !offered.has(key)).catch(() => {});
  return voice;
}

async function digest(data: ArrayBuffer) {
  const bytes = new Uint8Array(await crypto.subtle.digest("SHA-256", data));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}
