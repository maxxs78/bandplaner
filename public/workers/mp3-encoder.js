/*
 * Wandelt Tonspuren in MP3 um (LAME in WebAssembly, siehe Seite "Verwendete
 * Pakete und Lizenzen"). Der Encoder wird bewusst unveraendert und als eigene,
 * austauschbare Datei geladen.
 */
const BASE = "/vendor/wasm-media-encoders/";
importScripts(BASE + "WasmMediaEncoder.min.js");
const ready = WasmMediaEncoder.createEncoder("audio/mpeg", new URL(BASE + "mp3.wasm", self.location.origin).href);
const BLOCK = 44100;

onmessage = async ({ data: { id, channels, sampleRate, bitrate, gain, length } }) => {
  try {
    const encoder = await ready;
    const parts = [];
    encoder.configure({
      sampleRate,
      outputSampleRate: sampleRate === 48000 ? 48000 : 44100,
      channels: channels.length,
      bitrate,
    });
    for (let at = 0; at < length; at += BLOCK) {
      const size = Math.min(BLOCK, length - at);
      const block = channels.map((channel) => {
        const out = new Float32Array(size); // hinter dem Ende der Spur bleibt Stille
        const part = channel.subarray(at, at + size);
        for (let i = 0; i < part.length; i++) out[i] = Math.max(-1, Math.min(1, part[i] * gain));
        return out;
      });
      // Der Encoder verwendet seinen Speicher wieder, deshalb kopieren.
      parts.push(encoder.encode(block).slice());
    }
    parts.push(encoder.finalize().slice());
    postMessage({ id, blob: new Blob(parts, { type: "audio/mpeg" }) });
  } catch (error) {
    postMessage({ id, error: String((error && error.message) || error) });
  }
};
