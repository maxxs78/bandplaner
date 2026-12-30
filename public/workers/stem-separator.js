/*
 * Trennt einen Song auf der Grafikkarte in Einzelspuren (Demucs v4 ueber ONNX
 * Runtime Web). Laeuft nur im Browser, das Modell uebergibt die Seite.
 *
 * Vor- und Nachverarbeitung nach demucs (Copyright (c) Meta Platforms, Inc. and
 * affiliates) und timcsy/demucs-web (Copyright (c) 2024), beide MIT-Lizenz; Text
 * in stem-separator-LICENSE.txt.
 */
"use strict";
const ORT = new URL("/vendor/onnxruntime-web/", self.location.origin).href;
importScripts(ORT + "ort.webgpu.min.js");
ort.env.wasm.wasmPaths = ORT;
ort.env.wasm.numThreads = 1;

const N = 4096, HOP = 1024, SEG = 343980, BINS = 2048, FRAMES = 336, PAD = 1536;
// Diese Normalisierung liefert mit halber Genauigkeit NaN und muss auf die CPU.
const CPU_NODES = ["/ReduceMean","/Sub","/Pow","/ReduceMean_1","/Clip","/Sqrt","/Add","/Div",
  "/ReduceMean_2","/Sub_1","/Pow_1","/ReduceMean_3","/Clip_1","/Sqrt_1","/Add_1","/Div_1"];

const cos = new Float64Array(N / 2), sin = new Float64Array(N / 2), rev = new Uint16Array(N), win = new Float64Array(N);
for (let i = 0; i < N / 2; i++) { cos[i] = Math.cos(2 * Math.PI * i / N); sin[i] = Math.sin(2 * Math.PI * i / N); }
for (let i = 0; i < N; i++) {
  win[i] = 0.5 * (1 - Math.cos(2 * Math.PI * i / N));
  let r = 0; for (let b = 0; b < 12; b++) if (i & (1 << b)) r |= 1 << (11 - b);
  rev[i] = r;
}
/** Komplexe FFT an Ort und Stelle; dir -1 = vorwaerts, 1 = rueckwaerts (ohne 1/N). */
function fft(re, im, dir) {
  for (let i = 0; i < N; i++) { const j = rev[i]; if (j > i) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
  for (let size = 2; size <= N; size *= 2) {
    const h = size / 2, step = N / size;
    for (let i = 0; i < N; i += size) for (let j = 0; j < h; j++) {
      const wr = cos[j * step], wi = dir * sin[j * step], a = i + j, b = a + h;
      const xr = re[b] * wr - im[b] * wi, xi = re[b] * wi + im[b] * wr;
      re[b] = re[a] - xr; im[b] = im[a] - xi; re[a] += xr; im[a] += xi;
    }
  }
}
function reflectPad(x, l, r) {
  const n = x.length, out = new Float32Array(l + n + r);
  for (let i = 0; i < l; i++) out[i] = x[l - i];
  out.set(x, l);
  for (let i = 0; i < r; i++) out[l + n + i] = x[n - 2 - i];
  return out;
}
const re = new Float64Array(N), im = new Float64Array(N);

/** Spektrum [4, BINS, FRAMES]: links re/im, rechts re/im. Beide Kanaele teilen sich eine FFT. */
function spectrum(left, right) {
  const padR = PAD + FRAMES * HOP - SEG;
  const prep = (x) => reflectPad(reflectPad(x, PAD, padR), N / 2, N / 2);
  const L = prep(left), R = prep(right), out = new Float32Array(4 * BINS * FRAMES), S = BINS * FRAMES;
  const k = 0.5 / Math.sqrt(N);
  for (let f = 0; f < FRAMES; f++) {
    const at = (f + 2) * HOP;
    for (let i = 0; i < N; i++) { re[i] = L[at + i] * win[i]; im[i] = R[at + i] * win[i]; }
    fft(re, im, -1);
    for (let b = 0; b < BINS; b++) {
      const c = (N - b) & (N - 1), o = b * FRAMES + f;
      out[o] = (re[b] + re[c]) * k; out[S + o] = (im[b] - im[c]) * k;
      out[2 * S + o] = (im[b] + im[c]) * k; out[3 * S + o] = (re[c] - re[b]) * k;
    }
  }
  return out;
}

const OLEN = (FRAMES + 3) * HOP + N, wsum = new Float64Array(OLEN);
for (let f = 0; f < FRAMES + 4; f++) for (let i = 0; i < N; i++) wsum[f * HOP + i] += win[i] * win[i];
const accL = new Float64Array(OLEN), accR = new Float64Array(OLEN);

/** Ruecktransformation einer Spur; addiert den Zeitanteil und legt das Ergebnis in L/R ab. */
function synth(x, xt, t, L, R) {
  accL.fill(0); accR.fill(0);
  const S = BINS * FRAMES, base = t * 4 * S, k = Math.sqrt(N) / N;
  for (let f = 0; f < FRAMES; f++) {
    re.fill(0); im.fill(0);
    for (let b = 0; b < BINS; b++) {
      const o = base + b * FRAMES + f;
      const lr = x[o], li = b ? x[S + o] : 0, rr = x[2 * S + o], ri = b ? x[3 * S + o] : 0;
      re[b] = lr - ri; im[b] = li + rr;
      if (b) { re[N - b] = lr + ri; im[N - b] = rr - li; }
    }
    fft(re, im, 1);
    const at = (f + 2) * HOP;
    for (let i = 0; i < N; i++) { accL[at + i] += re[i] * win[i] * k; accR[at + i] += im[i] * win[i] * k; }
  }
  const off = N / 2 + PAD, tb = t * 2 * SEG;
  for (let i = 0; i < SEG; i++) {
    const w = wsum[off + i];
    L[i] = accL[off + i] / w + xt[tb + i];
    R[i] = accR[off + i] / w + xt[tb + SEG + i];
  }
}

/** Schneidet aus einer ONNX-Datei (Protobuf) den Teil zwischen den genannten Tensoren heraus. */
async function cutModel(buf, { mag, outputs }) {
  const b = new Uint8Array(buf), text = new TextDecoder(), enc = new TextEncoder();
  function* fields(p, end) {
    const num = () => { let r = 0, m = 1, c; do { c = b[p++]; r += (c & 127) * m; m *= 128; } while (c & 128); return r; };
    while (p < end) {
      const at = p, key = num(), kind = key & 7; let from = p;
      if (kind === 2) { const n = num(); from = p; p += n; } else if (kind === 0) num(); else p += kind === 5 ? 4 : 8;
      yield { id: Math.floor(key / 8), at, from, to: p };
    }
  }
  const str = (f) => text.decode(b.subarray(f.from, f.to));
  const varint = (n) => { const o = []; while (n > 127) { o.push((n % 128) | 128); n = Math.floor(n / 128); } o.push(n); return o; };
  const msg = (id, body) => [...varint(id * 8 + 2), ...varint(body.length), ...body];
  const tensor = (id, name, dims) => new Uint8Array(msg(id, [...msg(1, [...enc.encode(name)]), ...msg(2, msg(1, [8, 1, ...(dims ? msg(2, dims.flatMap((d) => msg(1, [8, ...varint(d)]))) : [])]))]));
  const model = [...fields(0, b.length)], graph = model.find((f) => f.id === 7), items = [...fields(graph.from, graph.to)];
  const nodes = items.filter((f) => f.id === 1).map((f) => { const p = [...fields(f.from, f.to)]; return { f, in: p.filter((x) => x.id === 1).map(str), out: p.filter((x) => x.id === 2).map(str) }; });
  const maker = new Map(nodes.flatMap((n) => n.out.map((o) => [o, n]))), keep = new Set(), used = new Set(), todo = Object.values(outputs);
  while (todo.length) { const t = todo.pop(); if (used.has(t)) continue; used.add(t); const n = maker.get(t); if (t === mag || t === "mix" || !n) continue; keep.add(n.f); todo.push(...n.in); }
  const wanted = (f) => f.id === 1 ? keep.has(f) : f.id === 5 ? used.has(str([...fields(f.from, f.to)].find((x) => x.id === 8))) : ![11, 12, 13].includes(f.id);
  const parts = [...items.filter(wanted).map((f) => b.subarray(f.at, f.to)), tensor(11, "mix", [1, 2, 343980]), tensor(11, mag, [1, 4, 2048, 336]), ...Object.values(outputs).map((o) => tensor(12, o))];
  const size = parts.reduce((n, p) => n + p.length, 0);
  return new Blob([...model.filter((f) => f !== graph).map((f) => b.subarray(f.at, f.to)), new Uint8Array([...varint(7 * 8 + 2), ...varint(size)]), ...parts]).arrayBuffer();
}

/** Pegel der lautesten 0,4 Sekunden in dB; so zaehlt auch ein Instrument, das nur kurz spielt. */
function loudest(l, r) {
  const size = 17640;
  let max = 0;
  for (let at = 0; at < l.length; at += size) {
    const end = Math.min(l.length, at + size);
    let sum = 0;
    for (let i = at; i < end; i++) sum += l[i] * l[i] + r[i] * r[i];
    max = Math.max(max, sum / 2 / size);
  }
  return 10 * Math.log10(max || 1e-12);
}

onmessage = async ({ data }) => {
  try {
    const { left, right, files, cut, tracks } = data, total = left.length, sessions = [];
    // Mit "cut" ist das Modell eine einzige Datei, die Spektrum und Ruecktransformation selbst sehr
    // langsam rechnet: Beides wird herausgeschnitten. Sonst beschreibt die erste Datei die Teilmodelle.
    let manifest;
    if (cut) {
      files[0] = await cutModel(files[0], cut);
      manifest = { mag: cut.mag, outputs: cut.outputs, pieces: [{ inputs: ["mix", cut.mag] }] };
    } else {
      manifest = JSON.parse(new TextDecoder().decode(files.shift()));
    }
    for (let i = 0; i < files.length; i++) {
      sessions.push(await ort.InferenceSession.create(files[i], {
        executionProviders: [!manifest.mag && i === 0 ? { name: "webgpu", forceCpuNodeNames: CPU_NODES } : "webgpu"],
        graphOptimizationLevel: "all", preferredOutputLocation: "gpu-buffer",
      }));
      files[i] = null;
      postMessage({ type: "progress", step: "preparing", current: i + 1, total: files.length });
    }

    // Wie im Original: ganzer Song auf Mittelwert 0 und Streuung 1.
    let mean = 0, sq = 0;
    for (let i = 0; i < total; i++) mean += (left[i] + right[i]) / 2;
    mean /= total;
    for (let i = 0; i < total; i++) { const v = (left[i] + right[i]) / 2 - mean; sq += v * v; }
    const std = Math.sqrt(sq / total) || 1;

    const stems = Array.from({ length: tracks }, () => [new Float32Array(total), new Float32Array(total)]);
    const weight = new Float32Array(total), stride = Math.floor(SEG * 0.75);
    const count = Math.max(1, Math.ceil((total - SEG) / stride) + 1);
    const tl = new Float32Array(SEG), tr = new Float32Array(SEG);
    for (let s = 0; s < count; s++) {
      const start = s * stride, len = Math.min(SEG, total - start);
      const mix = new Float32Array(2 * SEG);
      for (let i = 0; i < len; i++) { mix[i] = (left[start + i] - mean) / std; mix[SEG + i] = (right[start + i] - mean) / std; }
      const mag = spectrum(mix.subarray(0, SEG), mix.subarray(SEG));
      const map = { mix: new ort.Tensor("float32", mix, [1, 2, SEG]), [manifest.mag || "mag"]: new ort.Tensor("float32", mag, [1, 4, BINS, FRAMES]) };
      for (let i = 0; i < sessions.length; i++) {
        const feeds = {};
        for (const n of manifest.pieces[i].inputs) feeds[n] = map[n];
        Object.assign(map, await sessions[i].run(feeds));
      }
      const x = await map[manifest.outputs.freq].getData(), xt = await map[manifest.outputs.time].getData();
      if (!Number.isFinite(x[1000]) || !Number.isFinite(xt[1000])) throw new Error("NaN");
      for (let t = 0; t < tracks; t++) {
        synth(x, xt, t, tl, tr);
        const [L, R] = stems[t];
        for (let i = 0; i < len; i++) {
          const w = Math.min(i + 1, len - i);
          L[start + i] += tl[i] * std * w; R[start + i] += tr[i] * std * w;
          if (t === 0) weight[start + i] += w;
        }
      }
      for (const n in map) map[n].dispose();
      postMessage({ type: "progress", step: "separating", current: s + 1, total: count });
    }
    for (const [L, R] of stems) for (let i = 0; i < total; i++) { L[i] /= weight[i]; R[i] /= weight[i]; }
    const songLevel = loudest(left, right);
    postMessage({ type: "done", stems, songLevel, levels: stems.map(([L, R]) => loudest(L, R)) }, stems.flat().map((x) => x.buffer));
  } catch (e) { postMessage({ type: "error", message: e && e.message ? e.message : String(e) }); }
};
