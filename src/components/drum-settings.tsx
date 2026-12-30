"use client";

import { useId } from "react";
import { useTranslations } from "next-intl";
import { Label, Select } from "@/components/ui/input";
import { DRUM_MODES, type DrumMode } from "@/lib/metronome-engine";
import type { MetronomePrefs, UpdateMetronomePrefs } from "@/components/use-metronome";

/** Klick oder Schlagzeug aus der Notendatei. Gilt nur auf diesem Geraet. */
export function DrumSettings({ prefs, onChange }: { prefs: MetronomePrefs; onChange: UpdateMetronomePrefs }) {
  const t = useTranslations("stage.score");
  const id = useId();
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <div>
        <Label htmlFor={`${id}-mode`}>{t("mode")}</Label>
        <Select
          id={`${id}-mode`}
          value={prefs.drumMode}
          onChange={(e) => onChange({ drumMode: e.target.value as DrumMode })}
        >
          {DRUM_MODES.map((mode) => (
            <option key={mode} value={mode}>
              {t(`modes.${mode}`)}
            </option>
          ))}
        </Select>
      </div>
      {prefs.drumMode !== "click" && (
        <label className="block text-sm text-foreground">
          {t("drumVolume")}
          <input
            type="range"
            min={0}
            max={100}
            value={Math.round(prefs.drumVolume * 100)}
            onChange={(e) => onChange({ drumVolume: Number(e.target.value) / 100 })}
            className="mt-1 block w-full accent-primary"
          />
        </label>
      )}
    </div>
  );
}
