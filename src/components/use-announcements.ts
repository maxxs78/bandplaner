"use client";

import { useEffect, useState } from "react";
import { announcementTexts, buildClips, readClip, speakTexts, type Clip } from "@/lib/speech/announcements";
import { deleteVoice, downloadVoice, isVoiceStored, readVoice, type VoiceId } from "@/lib/speech/voices";
import type { AnnouncementClips } from "@/lib/score/announcement-cues";

export type AnnouncementState =
  | { step: "idle" | "ready" | "noSections" | "needsVoice" | "failed" }
  | { step: "downloading"; percent: number }
  | { step: "speaking"; done: number; total: number };

const IDLE: AnnouncementState = { step: "idle" };

/**
 * Haelt die Ansagen fuer die Songteile bereit. Fertige Ansagen bleiben im Browser
 * gespeichert; nur fuer neue wird die Stimme gebraucht, und die laedt erst nach
 * loadVoice(). waiting: Es kommen noch Songteile dazu.
 */
export function useAnnouncements(sections: string[], voice: VoiceId | null, waiting: boolean) {
  const [state, setState] = useState<AnnouncementState>(IDLE);
  const [result, setResult] = useState<{ voice: VoiceId; clips: AnnouncementClips | null } | null>(null);
  const [voiceStored, setVoiceStored] = useState(false);
  const [request, setRequest] = useState<{ attempt: number; download: VoiceId | null }>({
    attempt: 0,
    // Die Zustimmung gilt nur fuer diese Stimme.
    download: null,
  });
  const key = JSON.stringify([...new Set(sections)]);

  useEffect(() => {
    if (!voice || waiting) return;
    const abort = new AbortController();
    const { signal } = abort;
    const update = (next: AnnouncementState) => !signal.aborted && setState(next);
    void (async () => {
      const names: string[] = JSON.parse(key);
      if (names.length === 0) return update({ step: "noSections" });
      const texts = announcementTexts(names, voice);
      const clips = new Map<string, Clip>();
      const publish = () => !signal.aborted && setResult({ voice, clips: buildClips(names, voice, clips) });
      try {
        for (const text of texts) {
          const clip = await readClip(voice, text);
          if (clip) clips.set(text, clip);
        }
        let stored = await isVoiceStored(voice);
        if (signal.aborted) return;
        setVoiceStored(stored);
        publish();
        const missing = texts.filter((text) => !clips.has(text));
        if (missing.length === 0) return update({ step: "ready" });
        if (!stored && request.download !== voice) return update({ step: "needsVoice" });

        let files = stored ? await readVoice(voice) : undefined;
        if (!files) {
          update({ step: "downloading", percent: 0 });
          files = await downloadVoice(voice, signal, (share) =>
            update({ step: "downloading", percent: Math.round(share * 100) })
          );
          stored = await isVoiceStored(voice);
          if (!signal.aborted) setVoiceStored(stored);
        }
        update({ step: "speaking", done: 0, total: missing.length });
        const spoken = await speakTexts(missing, voice, files, signal, (done) =>
          update({ step: "speaking", done, total: missing.length })
        );
        for (const [text, clip] of spoken) clips.set(text, clip);
        publish();
        update({ step: spoken.size === missing.length ? "ready" : "failed" });
      } catch (e) {
        if (signal.aborted) return;
        console.error("[speech]", e);
        update({ step: "failed" });
      }
    })();
    return () => abort.abort();
  }, [key, voice, waiting, request]);

  return {
    clips: voice && result?.voice === voice ? result.clips : null,
    state: voice ? state : IDLE,
    voiceStored: voice !== null && voiceStored,
    /** Laedt die Stimme, falls noetig, oder versucht es erneut. */
    loadVoice: () => setRequest((prev) => ({ attempt: prev.attempt + 1, download: voice })),
    /** Bereits gesprochene Ansagen bleiben erhalten. */
    removeVoice: async () => {
      if (!voice) return;
      await deleteVoice(voice);
      setVoiceStored(false);
      setRequest((prev) => ({ attempt: prev.attempt + 1, download: null }));
    },
  };
}
