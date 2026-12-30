import { useCallback, useEffect, useRef, useState } from "react";

type Voice = { source: AudioBufferSourceNode; gain: GainNode };
type Graph = { context: AudioContext; voices: Map<AudioBuffer, Voice>; startedAt: number };

/** Kurzer Vorlauf, damit alle Spuren im selben Moment beginnen. */
const START_DELAY_SEC = 0.05;

/**
 * Spielt gleich lange Aufnahmen synchron ab. Umgeschaltet wird nur ueber die
 * Lautstaerken; "buffers" darf sich waehrend der Wiedergabe verkleinern.
 */
export function useSyncedPlayback(buffers: AudioBuffer[], levels: number[]) {
  const duration = buffers[0].duration;
  const [playing, setPlaying] = useState(false);
  const [position, setPosition] = useState(0);
  const graphRef = useRef<Graph | null>(null);
  /** Stelle, an der die Wiedergabe steht bzw. zuletzt begann. */
  const offsetRef = useRef(0);

  const currentPosition = useCallback(() => {
    const graph = graphRef.current;
    if (!graph || graph.voices.size === 0) return offsetRef.current;
    return Math.min(duration, offsetRef.current + Math.max(0, graph.context.currentTime - graph.startedAt));
  }, [duration]);

  const silence = useCallback(() => {
    const voices = graphRef.current?.voices;
    voices?.forEach(({ source, gain }) => {
      source.onended = null;
      source.stop();
      gain.disconnect();
    });
    voices?.clear();
  }, []);

  function start(from: number) {
    const context = graphRef.current?.context ?? new AudioContext();
    void context.resume();
    const startedAt = context.currentTime + START_DELAY_SEC;
    const voices: Graph["voices"] = new Map();
    buffers.forEach((buffer, i) => {
      const source = new AudioBufferSourceNode(context, { buffer });
      const gain = new GainNode(context, { gain: levels[i] });
      source.connect(gain).connect(context.destination);
      source.start(startedAt, from);
      voices.set(buffer, { source, gain });
    });
    voices.get(buffers[0])!.source.onended = () => {
      silence();
      offsetRef.current = 0;
      setPosition(0);
      setPlaying(false);
    };
    offsetRef.current = from;
    graphRef.current = { context, voices, startedAt };
    setPlaying(true);
  }

  function pause() {
    offsetRef.current = currentPosition();
    silence();
    setPosition(offsetRef.current);
    setPlaying(false);
  }

  function seek(to: number) {
    silence();
    offsetRef.current = to;
    setPosition(to);
    if (playing) start(to);
  }

  useEffect(() => {
    const graph = graphRef.current;
    graph?.voices.forEach((voice, buffer) => {
      const index = buffers.indexOf(buffer);
      if (index >= 0) {
        voice.gain.gain.setTargetAtTime(levels[index], graph.context.currentTime, 0.015);
        return;
      }
      voice.source.stop();
      voice.gain.disconnect();
      graph.voices.delete(buffer);
    });
  }, [buffers, levels]);

  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(() => setPosition(currentPosition()), 200);
    return () => clearInterval(timer);
  }, [playing, currentPosition]);

  useEffect(
    () => () => {
      silence();
      void graphRef.current?.context.close();
      graphRef.current = null;
    },
    [silence]
  );

  return { playing, position, duration, toggle: () => (playing ? pause() : start(currentPosition())), seek };
}
