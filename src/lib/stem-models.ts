import type { StemRole } from "@/lib/stem-roles";

/**
 * Modelle zum Trennen im Browser. Bandplaner liefert sie nicht mit und leitet sie
 * nicht durch, weil die Lizenz der Modelldaten ungeklaert ist: Der Browser laedt sie
 * nach Zustimmung direkt vom Anbieter. Fassung und Pruefsummen sind fest, damit dort
 * niemand unbemerkt etwas austauschen kann.
 */
type StemModel = {
  /** Seite des Anbieters, zum Nachlesen. */
  page: string;
  revision: string;
  files: { name: string; size: number; sha256: string }[];
  /** Spuren in der Reihenfolge, in der das Modell sie ausgibt. */
  roles: StemRole[];
  /** Rechnet mit halber Genauigkeit (WebGPU-Erweiterung "shader-f16"). */
  needsF16: boolean;
  /** Tensoren, zwischen denen der brauchbare Teil des Modells liegt (siehe stem-separator.js). */
  cut?: { mag: string; outputs: { freq: string; time: string } };
};

export const STEM_MODEL_IDS = ["htdemucs", "htdemucs_6s"] as const;
export type StemModelId = (typeof STEM_MODEL_IDS)[number];

/** Schalter je Modell, gleichnamig in den Einstellungen von Server und Band. */
export const STEM_MODEL_FIELDS = {
  htdemucs: "stemModel4Enabled",
  htdemucs_6s: "stemModel6Enabled",
} as const satisfies Record<StemModelId, string>;
export type StemModelFlags = Record<(typeof STEM_MODEL_FIELDS)[StemModelId], boolean>;

export function enabledStemModels(flags: StemModelFlags): StemModelId[] {
  return STEM_MODEL_IDS.filter((id) => flags[STEM_MODEL_FIELDS[id]]);
}

/** Feld im Formular, mit dem der Lizenzhinweis beim Einschalten bestaetigt wird. */
export const confirmField = (field: keyof StemModelFlags) => `${field}Confirmed` as const;

/** Wird ein Modell neu eingeschaltet, muss sein Lizenzhinweis bestaetigt sein. */
export function licensesConfirmed(before: StemModelFlags, after: Partial<StemModelFlags>, formData: FormData) {
  return Object.values(STEM_MODEL_FIELDS).every(
    (field) => !after[field] || before[field] || formData.get(confirmField(field)) === "on"
  );
}

export function stemModelFlagsFrom(formData: FormData): StemModelFlags {
  return {
    stemModel4Enabled: formData.get("stemModel4Enabled") === "on",
    stemModel6Enabled: formData.get("stemModel6Enabled") === "on",
  };
}

export const STEM_MODELS: Record<StemModelId, StemModel> = {
  htdemucs: {
    page: "https://huggingface.co/monteslu/htdemucs-web-onnx",
    revision: "a4a57cc0cf707e5b9a3e6ad3c2c4b21fcbe608c1",
    files: [
      { name: "htdemucs_split_manifest.json", size: 5318, sha256: "3b8f5089fa43b9483b816c837d69a955aeb8d0fb88bc8a0b57b778c1e9005768" },
      { name: "htdemucs_p00.onnx", size: 28110, sha256: "dc981b294afd05180890334d7a1994bd01af049c828634f5e9589c996baf9342" },
      { name: "htdemucs_p01.onnx", size: 16551977, sha256: "a3dbe16bfa14cc438bc9906e7949658794d4df8a23260815d4ebc7bbaa0e2cba" },
      { name: "htdemucs_p02.onnx", size: 293808, sha256: "2dd65ec05b6d1b3eba32394b7c39c3081d7086542373a5011e01a414b4f8504e" },
      { name: "htdemucs_p03.onnx", size: 6207085, sha256: "e306ad650ef8f41c34f5c68b0f25fbc2d9944ebecc810dddfd00e96f9370bf82" },
      { name: "htdemucs_p04.onnx", size: 21052, sha256: "b67b06ddbacdce6d25f3c2390018b1c3cac81124e85e99abeaab223b7a5ea4bd" },
      { name: "htdemucs_p05.onnx", size: 36401, sha256: "72800f59b4897a8d4768ae89a60712c24c3b35528348b6d3298a53cceed1df2a" },
      { name: "htdemucs_p06.onnx", size: 293435, sha256: "3a13a16ba15a5a6b1afb99597ab4dc72333d002d634964017244b46fec14be7d" },
      { name: "htdemucs_p07.onnx", size: 6205601, sha256: "745602c473ea3887e483fd2ced4ed191356294c9591d0cf595c9cf048c81ebf1" },
      { name: "htdemucs_p08.onnx", size: 16789948, sha256: "9885a20cd42090b0033c2dc9be4f236b15e930896d0040caf684f0600402e0a0" },
      { name: "htdemucs_p09.onnx", size: 12663168, sha256: "c477f4ce84e2a936effab2a2c6260dba42a4062e02fddeb5f18afe1d2c757615" },
      { name: "htdemucs_p10.onnx", size: 12656234, sha256: "56cc39a9bb812a5cd4daefe0a0d903dc7b752866d88694b4e7063dcf764a6060" },
      { name: "htdemucs_p11.onnx", size: 12663251, sha256: "6bbb50b8afe31ea1dce6c9c2a5025d5dd35a05331841eeeade983ac443b21e09" },
      { name: "htdemucs_p12.onnx", size: 12655956, sha256: "857583f4618a255f675cb146aef3276cf3aca682a0df34c05c2913ef6197ed50" },
      { name: "htdemucs_p13.onnx", size: 22007636, sha256: "a72774f04ee131596066c9768f430f8671e85635a44b56972310e368a3a5f71b" },
      { name: "htdemucs_p14.onnx", size: 5149584, sha256: "90542229d4662c01e428282838d1b39b840dfce7f2081a4ac5157e7b6fd3b6e3" },
      { name: "htdemucs_p15.onnx", size: 884773, sha256: "e46d3a24d84627ed85b13328a07e2717a9ddfdfb7fe8e318739d08db022b97c3" },
      { name: "htdemucs_p16.onnx", size: 441716, sha256: "1f4acdec85a277613cc7929d4f51601ce0a58bee5f77034f437192b7a8db0d66" },
      { name: "htdemucs_p17.onnx", size: 184145, sha256: "396a306a69ab388eb4b6773106c10862bb3249808109144c2d8e9b49c1d28988" },
      { name: "htdemucs_p18.onnx", size: 43437, sha256: "488d9cb2672cb1211a719a9170c76eef1cf1d278d832f8a756ce4cfa85836346" },
      { name: "htdemucs_p19.onnx", size: 73203, sha256: "331d197571f917b752416592b3cc776ede027a87258adf461d65bfd5753db327" },
      { name: "htdemucs_p20.onnx", size: 30725, sha256: "b7acdfcda80ca8d1f23768af12ec8b93d5b46d5f3918629859380ee5d864777e" },
    ],
    roles: ["drums", "bass", "other", "vocals"],
    needsF16: true,
  },
  htdemucs_6s: {
    page: "https://huggingface.co/kramp/htdemucs-6s-webgpu-onnx",
    revision: "0c850a01007f48d94900b21b49a0d0ae1a17239f",
    files: [
      {
        name: "htdemucs_6s.onnx",
        size: 284797240,
        sha256: "a3f5050696cda4b2344d465123acb21ee699dad7d0634dba1d282497a04ac86a",
      },
    ],
    roles: ["drums", "bass", "other", "vocals", "guitar", "piano"],
    needsF16: false,
    cut: { mag: "/Reshape_2_output_0", outputs: { freq: "/Add_3_output_0", time: "/Add_4_output_0" } },
  },
};

/** Aussage des Autors von Demucs zur ungeklaerten Lizenz der Modelldaten. */
export const MODEL_LICENSE_URL = "https://github.com/adefossez/demucs#license";

export function toStemModelId(value: unknown): StemModelId | null {
  return STEM_MODEL_IDS.find((id) => id === value) ?? null;
}

export function modelSize(id: StemModelId) {
  return STEM_MODELS[id].files.reduce((sum, file) => sum + file.size, 0);
}

const CACHE_NAME = "bandplaner-stem-models";

const fileUrls = (id: StemModelId) =>
  STEM_MODELS[id].files.map((file) => `${STEM_MODELS[id].page}/resolve/${STEM_MODELS[id].revision}/${file.name}`);

/** Vollstaendig im Browser gespeicherte Modelle. Dateien frueherer Fassungen werden dabei entfernt. */
export async function storedStemModels(): Promise<StemModelId[]> {
  const cache = await caches.open(CACHE_NAME);
  const stored = new Set((await cache.keys()).map((request) => request.url));
  const known = new Set(STEM_MODEL_IDS.flatMap(fileUrls));
  await Promise.all([...stored].filter((url) => !known.has(url)).map((url) => cache.delete(url)));
  return STEM_MODEL_IDS.filter((id) => fileUrls(id).every((url) => stored.has(url)));
}

export async function deleteStemModel(id: StemModelId) {
  const cache = await caches.open(CACHE_NAME);
  await Promise.all(fileUrls(id).map((url) => cache.delete(url)));
}

/** Die geladene Datei ist nicht die, die geprueft wurde. */
export class ModelChecksumError extends Error {}

/**
 * Laedt die Dateien eines Modells, bereits gespeicherte aus dem Browser. Der
 * Aufrufer muss vorher die Zustimmung eingeholt haben.
 */
export async function loadStemModel(id: StemModelId, signal: AbortSignal, onBytes: (loaded: number) => void) {
  const cache = await caches.open(CACHE_NAME);
  // Bitte an den Browser, die Daten auch bei knappem Platz zu behalten; ohne Garantie.
  void navigator.storage?.persist?.().catch(() => {});
  let loaded = 0;
  const count = (bytes: number) => {
    loaded += bytes;
    onBytes(loaded);
  };
  const urls = fileUrls(id);
  return Promise.all(
    STEM_MODELS[id].files.map(async ({ size, sha256 }, i) => {
      const stored = await cache.match(urls[i]);
      if (stored) {
        const data = await stored.arrayBuffer();
        count(size);
        return data;
      }
      const response = await fetch(urls[i], { signal, credentials: "omit", referrerPolicy: "no-referrer" });
      if (!response.ok || !response.body) throw new Error(`HTTP ${response.status}`);
      const parts: Uint8Array<ArrayBuffer>[] = [];
      const reader = response.body.getReader();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        parts.push(value);
        count(value.length);
      }
      const data = await new Blob(parts).arrayBuffer();
      const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", data));
      const hex = Array.from(digest, (byte) => byte.toString(16).padStart(2, "0")).join("");
      if (hex !== sha256) throw new ModelChecksumError();
      // Reicht der Platz nicht, wird das Modell beim naechsten Mal eben neu geladen.
      await cache.put(urls[i], new Response(data)).catch(() => {});
      return data;
    })
  );
}
