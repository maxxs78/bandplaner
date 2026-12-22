"use client";

import { useId } from "react";
import { useTranslations } from "next-intl";
import { Label, Select } from "@/components/ui/input";
import { CLICK_SOUNDS, type ClickSound } from "@/lib/metronome-engine";
import {
  MAX_DISPLAY_OFFSET_MS,
  MIN_DISPLAY_OFFSET_MS,
  type MetronomePrefs,
  type UpdateMetronomePrefs,
} from "@/components/use-metronome";

/** Klang, Lautstaerken, Einzaehler und Anzeigeversatz - gelten nur auf diesem Geraet. */
export function MetronomeDeviceSettings({
  prefs,
  onChange,
}: {
  prefs: MetronomePrefs;
  onChange: UpdateMetronomePrefs;
}) {
  const t = useTranslations("songs.metronome");
  const id = useId();
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <div>
        <Label htmlFor={`${id}-sound`}>{t("sound")}</Label>
        <Select
          id={`${id}-sound`}
          value={prefs.sound}
          onChange={(e) => onChange({ sound: e.target.value as ClickSound })}
        >
          {CLICK_SOUNDS.map((sound) => (
            <option key={sound} value={sound}>
              {t(`sounds.${sound}`)}
            </option>
          ))}
        </Select>
      </div>
      <label className="flex items-center gap-2 self-end pb-2 text-sm text-foreground">
        <input
          type="checkbox"
          checked={prefs.countIn}
          onChange={(e) => onChange({ countIn: e.target.checked })}
          className="h-4 w-4 accent-primary"
        />
        {t("countIn")}
      </label>
      {(["accentVolume", "normalVolume", "subVolume"] as const).map((key) => (
        <label key={key} className="block text-sm text-foreground">
          {t(key)}
          <input
            type="range"
            min={0}
            max={100}
            value={Math.round(prefs[key] * 100)}
            onChange={(e) => onChange({ [key]: Number(e.target.value) / 100 })}
            className="mt-1 block w-full accent-primary"
          />
        </label>
      ))}
      <label className="block text-sm text-foreground">
        {t("displayOffset", { ms: prefs.displayOffsetMs })}
        <input
          type="range"
          min={MIN_DISPLAY_OFFSET_MS}
          max={MAX_DISPLAY_OFFSET_MS}
          step={10}
          value={prefs.displayOffsetMs}
          onChange={(e) => onChange({ displayOffsetMs: Number(e.target.value) })}
          className="mt-1 block w-full accent-primary"
        />
        <span className="text-xs text-muted">{t("displayOffsetHint")}</span>
      </label>
    </div>
  );
}
