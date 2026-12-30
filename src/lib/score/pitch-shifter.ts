import type { SoundTouchNode } from "@soundtouchjs/audio-worklet";

const WORKLET_URL = "/audio-worklet/soundtouch-processor.js";
/** So viel spaeter kommt der Ton aus SoundTouch heraus (gemessen: 0,10 bis 0,14 s). */
const DELAY_SEC = 0.125;

/** AudioWorklets gibt es nur ueber HTTPS (oder localhost). */
export function canShiftPitch() {
  return window.isSecureContext && "AudioWorkletNode" in window;
}

type Routing = {
  element: HTMLAudioElement;
  source: MediaElementAudioSourceNode;
  node: SoundTouchNode;
  /** Laeuft der Ton gerade ueber SoundTouch? */
  active: boolean;
};

/**
 * Aendert die Tonhoehe eines <audio>-Elements mit SoundTouch, wie im
 * Uebungsmodus. Ohne Aenderung bleibt das Element unberuehrt.
 */
export function createPitchShifter() {
  let context: AudioContext | null = null;
  let prepared: Promise<typeof SoundTouchNode> | null = null;
  let routing: Routing | null = null;
  let semitones = 0;

  const resume = () => void context?.resume();

  function route(element: HTMLAudioElement, Node: typeof SoundTouchNode): Routing {
    if (routing?.element === element) return routing;
    release();
    const next: Routing = {
      element,
      source: context!.createMediaElementSource(element),
      node: new Node({ context: context! }),
      active: false,
    };
    next.source.connect(context!.destination);
    next.node.connect(context!.destination);
    element.addEventListener("play", resume);
    element.addEventListener("ratechange", syncRate);

    // Gemeldet wird die Stelle, die gerade zu hoeren ist: Danach richten sich
    // die Markierung im Notenbild und die mitlaufenden kuenstlichen Klaenge.
    const native = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, "currentTime")!;
    let soughtTo = 0;
    Object.defineProperty(element, "currentTime", {
      configurable: true,
      get() {
        const time: number = native.get!.call(element);
        if (!next.active) return time;
        return Math.max(Math.min(soughtTo, time), time - DELAY_SEC * element.playbackRate);
      },
      set(value: number) {
        soughtTo = value;
        native.set!.call(element, value);
      },
    });
    routing = next;
    return next;
  }

  function syncRate() {
    if (routing) routing.node.playbackRate.value = routing.element.playbackRate;
  }

  function release() {
    if (!routing) return;
    routing.element.removeEventListener("play", resume);
    routing.element.removeEventListener("ratechange", syncRate);
    routing.source.disconnect();
    routing.node.disconnect();
    routing = null;
  }

  return {
    async apply(element: HTMLAudioElement, value: number) {
      semitones = value;
      if (value === 0 && routing?.element !== element) return;
      context ??= new AudioContext();
      resume();
      const ctx = context;
      prepared ??= import("@soundtouchjs/audio-worklet").then(async ({ SoundTouchNode }) => {
        await SoundTouchNode.register(ctx, WORKLET_URL);
        return SoundTouchNode;
      });
      let Node: typeof SoundTouchNode;
      try {
        Node = await prepared;
      } catch (error) {
        prepared = null;
        throw error;
      }
      // Inzwischen verlassen oder die Tonquelle gewechselt.
      if (ctx.state === "closed" || !element.isConnected) return;

      const current = route(element, Node);
      const active = semitones !== 0;
      if (active) current.node.pitchSemitones.value = semitones;
      if (active === current.active) return;
      current.active = active;
      // SoundTouch gleicht auch die Tonhoehe bei geaendertem Tempo aus, das Element dann nicht.
      element.preservesPitch = !active;
      syncRate();
      current.source.disconnect();
      current.source.connect(active ? current.node : ctx.destination);
    },
    destroy() {
      release();
      if (context && context.state !== "closed") void context.close();
    },
  };
}
