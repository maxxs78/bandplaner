"use client";

import { useId } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Label, Select } from "@/components/ui/input";
import { VOICES, VOICE_LANGUAGES, voicePage, voicesOf, type VoiceId } from "@/lib/speech/voices";
import type { useAnnouncements } from "@/components/use-announcements";
import type { MetronomePrefs, UpdateMetronomePrefs } from "@/components/use-metronome";

/** Ansage des naechsten Songteils samt Stimme. Gilt nur auf diesem Geraet. */
export function AnnounceSettings({
  prefs,
  onChange,
  announcer,
}: {
  prefs: MetronomePrefs;
  onChange: UpdateMetronomePrefs;
  announcer: ReturnType<typeof useAnnouncements>;
}) {
  const t = useTranslations("stage.announce");
  const id = useId();
  const language = prefs.announce === "off" ? null : prefs.announce;
  const voice = language && prefs.announceVoices[language];
  const { state, voiceStored, loadVoice, removeVoice } = announcer;
  return (
    <div className="space-y-2">
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <Label htmlFor={`${id}-language`}>{t("label")}</Label>
          <Select
            id={`${id}-language`}
            value={prefs.announce}
            onChange={(e) => onChange({ announce: e.target.value as MetronomePrefs["announce"] })}
          >
            {(["off", ...VOICE_LANGUAGES] as const).map((value) => (
              <option key={value} value={value}>
                {t(`languages.${value}`)}
              </option>
            ))}
          </Select>
        </div>
        {language && voice && (
          <div>
            <Label htmlFor={`${id}-voice`}>{t("voice")}</Label>
            <Select
              id={`${id}-voice`}
              value={voice}
              onChange={(e) =>
                onChange({ announceVoices: { ...prefs.announceVoices, [language]: e.target.value as VoiceId } })
              }
            >
              {voicesOf(language).map((value) => (
                <option key={value} value={value}>
                  {t(`genders.${VOICES[value].gender}`, { name: VOICES[value].name })}
                </option>
              ))}
            </Select>
          </div>
        )}
        {language && (
          <label className="block text-sm text-foreground">
            {t("volume")}
            <input
              type="range"
              min={0}
              max={100}
              value={Math.round(prefs.announceVolume * 100)}
              onChange={(e) => onChange({ announceVolume: Number(e.target.value) / 100 })}
              className="mt-1 block w-full accent-primary"
            />
          </label>
        )}
      </div>
      {voice && (
        <div className="space-y-2 text-xs text-muted">
          <div role="status">
            <AnnounceStatus state={state} />
          </div>
          {state.step === "needsVoice" && (
            <>
              <p>
                {t.rich("source", {
                  name: VOICES[voice].name,
                  size: Math.round(VOICES[voice].files.model.size / 1e6),
                  link: (chunks) => (
                    <a href={voicePage(voice)} target="_blank" rel="noopener noreferrer" className="text-primary underline">
                      {chunks}
                    </a>
                  ),
                })}
              </p>
              <Button type="button" variant="secondary" size="sm" onClick={loadVoice}>
                {t("load")}
              </Button>
            </>
          )}
          {state.step === "failed" && (
            <Button type="button" variant="secondary" size="sm" onClick={loadVoice}>
              {t("retry")}
            </Button>
          )}
          {voiceStored && state.step === "ready" && (
            <Button type="button" variant="ghost" size="sm" title={t("removeHint")} onClick={() => void removeVoice()}>
              {t("remove")}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

export function AnnounceStatus({ state }: { state: ReturnType<typeof useAnnouncements>["state"] }) {
  const t = useTranslations("stage.announce");
  if (state.step === "idle") return null;
  if (state.step === "downloading") return <p>{t("downloading", { percent: state.percent })}</p>;
  if (state.step === "speaking") return <p>{t("speaking", { done: state.done, total: state.total })}</p>;
  const warning = state.step === "needsVoice" || state.step === "failed";
  return <p className={warning ? "text-warning" : undefined}>{t(state.step)}</p>;
}
