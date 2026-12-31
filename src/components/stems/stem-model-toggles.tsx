"use client";

import { useTranslations } from "next-intl";
import { ModelLicenseNote } from "@/components/stems/model-license-note";
import { ToggleRow } from "@/components/ui/toggle-row";
import {
  confirmField,
  STEM_MODEL_FIELDS,
  STEM_MODEL_IDS,
  STEM_MODELS,
  type StemModelFlags,
  type StemModelId,
} from "@/lib/stem-models";

/** Schalter fuer die KI-Modelle mit eingeschraenkter Lizenz, fuer Server und Band. */
export function StemModelToggles({
  flags,
  saved,
  allowed,
  onChange,
}: {
  flags: StemModelFlags;
  /** Gespeicherter Stand: Neu Eingeschaltetes muss bestaetigt werden. */
  saved: StemModelFlags;
  /** Vom Server freigegebene Modelle; fehlt in der Server-Administration. */
  allowed?: StemModelId[];
  onChange: (flags: StemModelFlags) => void;
}) {
  const t = useTranslations("stems.modelSwitches");
  const tModels = useTranslations("stems.separate.models");
  return (
    <>
      {STEM_MODEL_IDS.map((id) => {
        const field = STEM_MODEL_FIELDS[id];
        const locked = allowed !== undefined && !allowed.includes(id);
        return (
          <div key={id} className="space-y-2">
            <ToggleRow
              name={field}
              label={`${tModels(`${id}.label`)} (Demucs)`}
              description={locked ? `${t(`license.${id}`)} ${t("locked")}` : t(`license.${id}`)}
              checked={!locked && flags[field]}
              disabled={locked}
              onChange={(on) => onChange({ ...flags, [field]: on })}
            />
            {!locked && flags[field] && !saved[field] && (
              <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-warning bg-warning/10 p-3 text-sm text-foreground">
                <input
                  type="checkbox"
                  name={confirmField(field)}
                  required
                  className="mt-0.5 h-4 w-4 shrink-0 accent-primary"
                />
                {t(`confirm.${id}`)}
              </label>
            )}
          </div>
        );
      })}
      <p className="px-3 text-xs text-muted">
        <ModelLicenseNote />
      </p>
      <p className="flex flex-wrap gap-x-3 px-3 text-xs text-muted">
        {STEM_MODEL_IDS.map((id) => (
          <a
            key={id}
            href={STEM_MODELS[id].page}
            target="_blank"
            rel="noopener noreferrer"
            className="text-primary hover:underline"
          >
            {t("source", { name: tModels(`${id}.label`) })}
          </a>
        ))}
      </p>
    </>
  );
}
