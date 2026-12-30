/*
 * Spricht kurze Texte mit einer Piper-Stimme ein (Ansagen auf der Buehne). Die
 * Aussprache ermittelt piper-phonemize mit eSpeak NG, den Ton erzeugt ONNX Runtime
 * Web. Laeuft nur im Browser, die Stimme uebergibt die Seite.
 */
"use strict";
const ORT = new URL("/vendor/onnxruntime-web/", self.location.origin).href;
const PIPER = new URL("/vendor/piper-wasm/", self.location.origin).href;
importScripts(ORT + "ort.wasm.min.js", PIPER + "piper_phonemize.js");
ort.env.wasm.wasmPaths = ORT;
ort.env.wasm.numThreads = 1;

let config, session, wasm, data;

async function load(name) {
  const response = await fetch(PIPER + name);
  if (!response.ok) throw new Error("HTTP " + response.status);
  return response.arrayBuffer();
}

// Das Programm beendet sich nach jedem Text, deshalb jedes Mal eine neue Instanz.
async function phonemeIds(text) {
  let ids;
  const program = await createPiperPhonemize({
    print: (line) => { ids = JSON.parse(line).phoneme_ids; },
    printErr: (line) => console.warn(line),
    wasmBinary: wasm,
    getPreloadedPackage: () => data,
    locateFile: (name) => PIPER + name,
  });
  program.callMain(["-l", config.espeak.voice, "--input", JSON.stringify([{ text }]), "--espeak_data", "/espeak-ng-data"]);
  if (!ids) throw new Error("Aussprache nicht ermittelt: " + text);
  return mergeVowels(config.espeak.voice === "de" ? fixGermanR(ids) : ids);
}

/**
 * Die deutschen Stimmen haben das "r" vor Vokalen als "r" gelernt, piper-phonemize
 * liefert nach Konsonanten noch "ɾ". Sonst wird "drei" zu "dei".
 */
function fixGermanR(ids) {
  const map = config.phoneme_id_map;
  const id = (phoneme) => (map[phoneme] || [])[0];
  const vowels = new Set(Array.from("aeiouyøœɐɑɒɔəɛɜɪʊʌʏæ", id));
  const skip = [0, id("ˈ"), id("ˌ")];
  return ids.map((value, i) => {
    if (value !== id("ɾ")) return value;
    let next = i + 1;
    while (skip.includes(ids[next])) next++;
    return vowels.has(ids[next]) ? id("r") : value;
  });
}

/**
 * Neuere Stimmen kennen Doppellaute wie "ai" (drei) als einen Laut, piper-phonemize
 * liefert dafuer noch zwei. Nach jedem Laut steht eine Pause (id 0).
 */
function mergeVowels(ids) {
  const map = config.phoneme_id_map;
  const pairs = (config.vowel_clusters || []).filter(([a, b]) => map[a] && map[b] && map[a + b]);
  const result = [];
  for (let i = 0; i < ids.length; i++) {
    const pair = pairs.find(([a, b]) => ids[i] === map[a][0] && ids[i + 1] === 0 && ids[i + 2] === map[b][0]);
    if (pair) {
      result.push(map[pair[0] + pair[1]][0]);
      i += 2;
    } else result.push(ids[i]);
  }
  return result;
}

self.onmessage = async (event) => {
  try {
    if (event.data.model) {
      config = event.data.config;
      [wasm, data, session] = await Promise.all([
        load("piper_phonemize.wasm"),
        load("piper_phonemize.data"),
        ort.InferenceSession.create(event.data.model, { executionProviders: ["wasm"] }),
      ]);
      self.postMessage({});
      return;
    }
    const ids = await phonemeIds(event.data.text);
    const { noise_scale, length_scale, noise_w } = config.inference;
    // Mit mehr Zufall geraten so kurze Texte mal zu lang, mal undeutlich.
    const noise = [Math.min(noise_scale, 0.5), Math.min(noise_w, 0.333)];
    const output = await session.run({
      input: new ort.Tensor("int64", BigInt64Array.from(ids, BigInt), [1, ids.length]),
      input_lengths: new ort.Tensor("int64", BigInt64Array.of(BigInt(ids.length)), [1]),
      scales: new ort.Tensor("float32", Float32Array.of(noise[0], length_scale * event.data.pace, noise[1]), [3]),
    });
    const samples = Float32Array.from(Object.values(output)[0].data);
    self.postMessage({ samples, rate: config.audio.sample_rate }, [samples.buffer]);
  } catch (error) {
    self.postMessage({ error: String((error && error.message) || error) });
  }
};
