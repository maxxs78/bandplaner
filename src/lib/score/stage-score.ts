import type * as AlphaTabModule from "@coderline/alphatab";
import {
  applyColors,
  coreSettings,
  hasTabs,
  hideHeader,
  loadLibrary,
  SOUND_PACKS,
  type AlphaTab,
  type Score,
  type Track,
} from "@/lib/score/alphatab-library";
import { guessStemRole, type StemRole } from "@/lib/stem-roles";
import type { ScoreView } from "@/lib/score/engine";
import { buildLyrics, type LyricBeat, type LyricLine } from "@/lib/score/lyrics";
import type { DrumNote, ScoreTimeline, TimelineBar } from "@/lib/score/timeline";

/**
 * Notendatei fuer Metronom und Buehne: Ablauf, Schlagzeugklaenge und Notenband.
 * Den Player der Notenbibliothek nutzt die Buehne bewusst nicht. Er meldet
 * Schlaege verspaetet und verliert nach Tempowechseln den Gleichlauf; so laufen
 * Klick, Schlagzeug und Bild ueber die Uhr des Metronoms.
 */

export type StageTrack = { index: number; name: string; tabs: boolean; role: StemRole };

export type StageScore = {
  timeline: ScoreTimeline;
  tracks: StageTrack[];
  /** Liedtext der Datei, leer = keiner enthalten. */
  lyrics: LyricLine[];
  /** Nur fuer das Notenband. */
  handle: Score;
};

/** GM-Programme (ab 0), an denen sich das Instrument erkennen laesst. */
function trackRole(track: Track): StemRole {
  if (track.staves.some((s) => s.isPercussion)) return "drums";
  const byName = guessStemRole(track.name);
  if (byName !== "other") return byName;
  const { program } = track.playbackInfo;
  if (program >= 32 && program < 40) return "bass";
  if (program >= 24 && program < 32) return "guitar";
  if (program < 24) return hasTabs(track) ? "guitar" : "piano";
  if (program >= 52 && program < 55) return "vocals";
  return "other";
}

const PERCUSSION_CHANNEL = 9;

/** Sammelt, was der Ablauf braucht; alles andere der erzeugten Wiedergabe faellt weg. */
class DrumCollector implements AlphaTabModule.midi.IMidiFileHandler {
  readonly notes: { tick: number; key: number; velocity: number }[] = [];
  addTickShift() {}
  addTimeSignature() {}
  addRest() {}
  addMetronome() {}
  addControlChange() {}
  addProgramChange() {}
  addTempo() {}
  addBend() {}
  addNoteBend() {}
  finishTrack() {}
  addNote(_track: number, start: number, _length: number, key: number, velocity: number, channel: number) {
    if (channel % 16 === PERCUSSION_CHANNEL && velocity > 0) this.notes.push({ tick: start, key, velocity });
  }
}

function buildTimeline(alphaTab: AlphaTab, score: Score): ScoreTimeline {
  const collector = new DrumCollector();
  const generator = new alphaTab.midi.MidiFileGenerator(score, null, collector);
  generator.generate();
  const lookup = generator.tickLookup;
  lookup.updateSyncPoints([]); // erst danach gelten die Tempi der Datei
  const toTime = (tick: number) => lookup.tickToTime(tick) / 1000;
  const drums: DrumNote[] = collector.notes
    .map(({ tick, key, velocity }) => ({ time: toTime(tick), key, velocity }))
    .sort((a, b) => a.time - b.time);
  // Ein Wiederholungszeichen fuehrt an den Anfang desselben Teils zurueck: Der weitere
  // Durchgang ist kein neuer Songteil. Kommt der Teil spaeter wieder, dagegen schon.
  let running = -1;
  const sectionOf = ({ index, section }: (typeof lookup.masterBars)[number]["masterBar"]) => {
    if (!section || index === running) return null;
    running = index;
    return section.text || section.marker || null;
  };
  const bars = lookup.masterBars.map<TimelineBar>(({ masterBar, start, end }) => ({
    index: masterBar.index,
    start: toTime(start),
    end: toTime(end),
    startTick: start,
    endTick: end,
    numerator: masterBar.timeSignatureNumerator,
    denominator: masterBar.timeSignatureDenominator,
    section: sectionOf(masterBar),
    drums: collector.notes.some((n) => n.tick >= start && n.tick < end),
  }));
  const first = score.masterBars[0];
  return {
    bars,
    drums,
    duration: bars.at(-1)?.end ?? 0,
    tempo: score.tempo,
    timeSignature: `${first.timeSignatureNumerator}/${first.timeSignatureDenominator}`,
    toTime,
    toTick: (time) => lookup.timeToTick(time * 1000),
  };
}

/** Liedtext der Spur, die am meisten davon enthaelt. */
function readLyrics(score: Score, { bars, toTime }: ScoreTimeline): LyricLine[] {
  const beatsOf = (track: Track, index: number): LyricBeat[] =>
    track.staves
      .flatMap((staff) => staff.bars[index]?.voices ?? [])
      .flatMap((voice) => voice.beats)
      .filter((beat) => beat.lyrics?.some((text) => text?.trim()))
      .map((beat) => ({
        tick: beat.playbackStart,
        duration: beat.playbackDuration,
        texts: Array.from(beat.lyrics!, (text) => text ?? ""),
      }))
      .sort((a, b) => a.tick - b.tick);
  const best = score.tracks
    .map((track) => {
      const byBar = score.masterBars.map((_, i) => beatsOf(track, i));
      return { byBar, count: byBar.reduce((sum, beats) => sum + beats.length, 0) };
    })
    .reduce((a, b) => (b.count > a.count ? b : a));
  return best.count > 0 ? buildLyrics(bars, (index) => best.byBar[index], toTime) : [];
}

/** Liest eine Notendatei. Wirft, wenn sie nicht lesbar ist. */
export async function readStageScore(bytes: Uint8Array): Promise<StageScore> {
  const alphaTab = await loadLibrary();
  const score = alphaTab.importer.ScoreLoader.loadScoreFromBytes(bytes);
  if (score.tracks.length === 0 || score.masterBars.length === 0) throw new Error("Keine Spuren");
  // Eine enthaltene Aufnahme braucht hier niemand, sie belegt nur Speicher.
  score.backingTrack = undefined;
  // Zusammengefasste Pausentakte haetten im Notenband keine eigene Stelle.
  score.stylesheet.multiTrackMultiBarRest = false;
  score.stylesheet.perTrackMultiBarRest = null;
  const timeline = buildTimeline(alphaTab, score);
  return {
    timeline,
    lyrics: readLyrics(score, timeline),
    tracks: score.tracks.map((track) => ({
      index: track.index,
      name: track.name.trim(),
      tabs: hasTabs(track),
      role: trackRole(track),
    })),
    handle: score,
  };
}

// --- Schlagzeugklaenge --------------------------------------------------------

/** Einzelne Schlaege als fertige Klaenge. */
export type DrumKit = Map<string, AudioBuffer>;
export const drumKey = (note: Pick<DrumNote, "key" | "velocity">) => `${note.key}:${note.velocity}`;

const SAMPLE_RATE = 44100;
/** Becken und offene Hi-Hat klingen lange nach. */
const LONG_KEYS = new Set([46, 49, 51, 52, 53, 55, 57, 59]);
const slotSeconds = (key: number) => (LONG_KEYS.has(key) ? 4 : 2);
const SILENCE = 0.0008;
/** Damit Schlagzeug und Klick zusammen nicht uebersteuern. */
const PEAK = 0.55;

const sounds: DrumKit = new Map();
let gain = 0;
let queue: Promise<unknown> = Promise.resolve();
let soundFont: Promise<Uint8Array> | null = null;

function loadSoundFont() {
  soundFont ??= fetch(SOUND_PACKS.standard)
    .then(async (response) => {
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return new Uint8Array(await response.arrayBuffer());
    })
    .catch((e) => {
      soundFont = null;
      throw e;
    });
  return soundFont;
}

/**
 * Erzeugt die Klaenge aller vorkommenden Schlaege. Bereits erzeugte bleiben
 * erhalten und gelten fuer alle Songs; danach ist keine Verbindung mehr noetig.
 */
export function prepareDrumKit(timelines: ScoreTimeline[]): Promise<DrumKit> {
  const wanted = new Map(timelines.flatMap((t) => t.drums).map((note) => [drumKey(note), note]));
  const result = queue.then(async () => {
    const missing = [...wanted].filter(([key]) => !sounds.has(key)).map(([, note]) => note);
    if (missing.length > 0) await renderDrums(missing);
    return new Map(sounds);
  });
  queue = result.catch(() => {});
  return result;
}

async function renderDrums(notes: DrumNote[]) {
  const [alphaTab, font] = await Promise.all([loadLibrary(), loadSoundFont()]);
  const { midi, synth } = alphaTab;
  const file = new midi.MidiFile();
  const handler = new midi.AlphaSynthMidiFileHandler(file);
  handler.addTempo(0, 60); // ein Viertel = eine Sekunde
  handler.addProgramChange(0, 0, PERCUSSION_CHANNEL, 0);
  let seconds = 0;
  for (const note of notes) {
    handler.addNote(0, seconds * file.division, file.division, note.key, note.velocity, PERCUSSION_CHANNEL);
    seconds += slotSeconds(note.key);
  }
  handler.finishTrack(0, seconds * file.division);

  const options = new synth.AudioExportOptions();
  options.sampleRate = SAMPLE_RATE;
  options.soundFonts = [font];
  const exporter = new synth.AlphaSynthAudioExporter(options);
  exporter.loadMidiFile(file);
  const total = seconds * SAMPLE_RATE;
  const samples = new Float32Array(total * 2);
  let filled = 0;
  while (filled < samples.length) {
    const chunk = exporter.render(500);
    if (!chunk) break;
    samples.set(chunk.samples.subarray(0, samples.length - filled), filled);
    filled += chunk.samples.length;
    // Zwischendurch der Oberflaeche und dem laufenden Klick Zeit lassen.
    await new Promise((resolve) => setTimeout(resolve));
  }

  if (!gain) {
    let peak = 0;
    for (const x of samples) peak = Math.max(peak, Math.abs(x));
    if (!peak) throw new Error("Klangpaket ohne Schlagzeug");
    gain = PEAK / peak;
  }
  let from = 0;
  for (const note of notes) {
    const length = slotSeconds(note.key) * SAMPLE_RATE;
    sounds.set(drumKey(note), toBuffer(samples.subarray(from * 2, (from + length) * 2)));
    from += length;
  }
}

/** Trennt die Kanaele und entfernt die Stille am Ende. */
function toBuffer(interleaved: Float32Array) {
  let end = interleaved.length - 1;
  while (end > 0 && Math.abs(interleaved[end]) * gain < SILENCE) end--;
  const length = Math.max(1, Math.ceil((end + 1) / 2));
  const buffer = new AudioBuffer({ length, numberOfChannels: 2, sampleRate: SAMPLE_RATE });
  const fade = Math.min(length, 400);
  for (let c = 0; c < 2; c++) {
    const data = buffer.getChannelData(c);
    for (let i = 0; i < length; i++) data[i] = interleaved[i * 2 + c] * gain * Math.min(1, (length - i) / fade);
  }
  return buffer;
}

// --- Notenband ------------------------------------------------------------------

export type StripDisplay = { view: ScoreView; zoom: number; dark: boolean; evenBars: boolean };

export interface ScoreStrip {
  show(score: StageScore, track: number, display: StripDisplay): void;
  /**
   * Stelle im Notenbild in Pixeln: scroll laeuft innerhalb eines Takts
   * gleichmaessig, cursor sitzt genau auf den Noten. null, solange nichts
   * gezeichnet ist.
   */
  positionAt(time: number): { scroll: number; cursor: number } | null;
  destroy(): void;
}

type BarGeometry = { x: number; width: number; points: { tick: number; x: number }[] };

export async function createScoreStrip(
  host: HTMLElement,
  events: { onRendered: () => void; onError: (error: unknown) => void }
): Promise<ScoreStrip> {
  const alphaTab = await loadLibrary();
  const api = new alphaTab.AlphaTabApi(host, {
    core: { ...coreSettings(), enableLazyLoading: false },
    display: { layoutMode: alphaTab.LayoutMode.Horizontal },
    player: { playerMode: alphaTab.PlayerMode.Disabled },
  });
  hideHeader(alphaTab, api);
  api.settings.notation.elements.set(alphaTab.NotationElement.GuitarTuning, false);

  let shown: { score: StageScore; track: Track; display: StripDisplay } | null = null;
  let geometry: BarGeometry[] | null = null;
  /** Der erste Durchgang misst, wie breit die Takte von sich aus sind. */
  let measuring = false;

  function setWidths(width: (bar: number) => number) {
    if (!shown) return;
    const { masterBars } = shown.score.handle;
    masterBars.forEach((masterBar, i) => {
      masterBar.displayWidth = width(i);
      for (const staff of shown!.track.staves) staff.bars[i].displayWidth = masterBar.displayWidth;
    });
  }

  function render() {
    if (!shown) return;
    api.renderScore(shown.score.handle, [shown.track.index]);
  }

  function readGeometry() {
    const lookup = api.boundsLookup;
    if (!shown || !lookup) return null;
    return shown.score.handle.masterBars.map<BarGeometry>((masterBar, i) => {
      const bounds = lookup.findMasterBarByIndex(i)?.realBounds;
      const x = bounds?.x ?? 0;
      const width = bounds?.w ?? 0;
      const points = shown!.track.staves
        .flatMap((staff) => staff.bars[masterBar.index]?.voices ?? [])
        .flatMap((voice) => voice.beats)
        .flatMap((beat) => {
          const found = lookup.findBeat(beat);
          return found ? [{ tick: beat.playbackStart, x: found.onNotesX }] : [];
        })
        .sort((a, b) => a.tick - b.tick || a.x - b.x)
        .filter((p, j, all) => j === 0 || (p.tick > all[j - 1].tick && p.x > all[j - 1].x));
      return { x, width, points };
    });
  }

  api.postRenderFinished.on(() => {
    if (!shown) return;
    const next = readGeometry();
    if (measuring && next) {
      measuring = false;
      const { scale } = api.settings.display;
      const { masterBars } = shown.score.handle;
      const ticks = masterBars.map((bar) => bar.calculateDuration());
      // So breit, dass auch der dichteste Takt seinen natuerlichen Platz behaelt.
      const perTick = Math.max(...next.map((bar, i) => bar.width / scale / ticks[i]));
      setWidths((i) => perTick * ticks[i]);
      render();
      return;
    }
    geometry = next;
    events.onRendered();
  });
  api.error.on((e) => events.onError(e));

  /** Stelle in einem Takt; ausserhalb der Noten geht es gleichmaessig weiter. */
  function xInBar(bar: BarGeometry, tick: number, duration: number) {
    const anchors = [...bar.points, { tick: duration, x: bar.x + bar.width }];
    if (anchors[0].tick > 0) anchors.unshift({ tick: 0, x: bar.x });
    const index = anchors.findIndex((p) => p.tick > tick);
    const b = anchors[index < 0 ? anchors.length - 1 : Math.max(1, index)];
    const a = anchors[Math.max(0, anchors.indexOf(b) - 1)];
    return b.tick > a.tick ? a.x + ((tick - a.tick) / (b.tick - a.tick)) * (b.x - a.x) : b.x;
  }

  return {
    show(score, index, display) {
      const track = score.handle.tracks[index];
      if (!track) return;
      geometry = null;
      shown = { score, track, display };
      const view = hasTabs(track) ? display.view : "notes";
      for (const staff of track.staves) {
        staff.showTablature = view !== "notes";
        staff.showStandardNotation = view !== "tabs";
      }
      applyColors(alphaTab, api, display.dark);
      api.settings.display.scale = display.zoom;
      api.updateSettings();
      setWidths(() => -1);
      measuring = display.evenBars;
      render();
    },
    positionAt(time) {
      if (!geometry || !shown) return null;
      const { bars, toTick } = shown.score.timeline;
      if (time <= 0) {
        const x = xInBar(geometry[bars[0].index], 0, bars[0].endTick - bars[0].startTick);
        return { scroll: x, cursor: x };
      }
      const last = bars.length - 1;
      let at = bars.findIndex((bar) => time < bar.end);
      if (at < 0) at = last;
      const bar = bars[at];
      const box = geometry[bar.index];
      const duration = bar.endTick - bar.startTick;
      const tick = Math.min(duration, toTick(time) - bar.startTick);
      // Von der ersten Note eines Takts zur ersten des naechsten, damit es an Taktstrichen nicht ruckt.
      const from = xInBar(box, 0, duration);
      const following = geometry[bar.index + 1];
      const to = following ? (following.points[0]?.x ?? following.x) : box.x + box.width;
      return { scroll: from + (tick / duration) * (to - from), cursor: xInBar(box, tick, duration) };
    },
    destroy() {
      shown = null;
      api.destroy();
    },
  };
}
