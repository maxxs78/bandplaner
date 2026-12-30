"use client";

import { useEffect, useRef, useState } from "react";
import { prepareDrumKit, readStageScore, type DrumKit, type StageScore } from "@/lib/score/stage-score";

type Loaded = {
  /** Je Adresse; null = nicht ladbar oder nicht lesbar. */
  scores: Record<string, StageScore | null>;
  kit: DrumKit | null;
  kitFailed: boolean;
};

const NOTHING: Loaded = { scores: {}, kit: null, kitFailed: false };

/**
 * Laedt Notendateien und Schlagzeugklaenge vorab, damit die Seite danach ohne
 * Verbindung auskommt. enabled: Schlagzeug oder Notenband ist eingeschaltet.
 */
export function useStageScores(urls: string[], { enabled, drums }: { enabled: boolean; drums: boolean }) {
  const [loaded, setLoaded] = useState<Loaded>(NOTHING);
  const [attempt, setAttempt] = useState(0);
  const cache = useRef(new Map<string, StageScore>());
  // Die Liste entsteht bei jedem Zeichnen neu, ihr Inhalt zaehlt.
  const key = [...new Set(urls)].join("\n");

  useEffect(() => {
    if (!enabled || !key) return;
    const abort = new AbortController();
    void (async () => {
      for (const url of key.split("\n")) {
        let score = cache.current.get(url) ?? null;
        if (!score) {
          try {
            const response = await fetch(url, { signal: abort.signal });
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            score = await readStageScore(new Uint8Array(await response.arrayBuffer()));
            cache.current.set(url, score);
          } catch (e) {
            if (abort.signal.aborted) return;
            console.error("[stage-score]", e);
          }
        }
        if (abort.signal.aborted) return;
        const result = score;
        setLoaded((prev) => ({ ...prev, scores: { ...prev.scores, [url]: result } }));
      }
      if (!drums) return;
      const timelines = key.split("\n").flatMap((url) => cache.current.get(url)?.timeline ?? []);
      if (!timelines.some((t) => t.drums.length > 0)) return;
      try {
        const kit = await prepareDrumKit(timelines);
        if (!abort.signal.aborted) setLoaded((prev) => ({ ...prev, kit, kitFailed: false }));
      } catch (e) {
        if (abort.signal.aborted) return;
        console.error("[stage-score]", e);
        setLoaded((prev) => ({ ...prev, kitFailed: true }));
      }
    })();
    return () => abort.abort();
  }, [key, enabled, drums, attempt]);

  const wanted = enabled && key ? key.split("\n") : [];
  const done = wanted.filter((url) => url in loaded.scores).length;
  const failed = wanted.filter((url) => loaded.scores[url] === null).length;
  const hasDrums = wanted.some((url) => (loaded.scores[url]?.timeline.drums.length ?? 0) > 0);
  return {
    scores: enabled ? loaded.scores : NOTHING.scores,
    kit: loaded.kit,
    total: wanted.length,
    done,
    failed,
    /** Dateien oder Klaenge sind noch unterwegs. */
    loading: done < wanted.length || (drums && hasDrums && !loaded.kit && !loaded.kitFailed),
    kitFailed: drums && loaded.kitFailed,
    retry: () => {
      setLoaded((prev) => ({
        ...prev,
        kitFailed: false,
        scores: Object.fromEntries(Object.entries(prev.scores).filter(([, score]) => score)),
      }));
      setAttempt((n) => n + 1);
    },
  };
}
