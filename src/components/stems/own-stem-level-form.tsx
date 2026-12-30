"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { Label, Select } from "@/components/ui/input";
import { OWN_STEM_LEVELS, toOwnStemLevel, type OwnStemLevel } from "@/lib/stem-roles";

/** "Meine Spur im Mehrspur-Modus": speichert sofort bei der Auswahl. */
export function OwnStemLevelForm({
  action,
  initialLevel,
}: {
  action: (level: string) => Promise<void>;
  initialLevel: OwnStemLevel;
}) {
  const t = useTranslations("profile.ownStem");
  const [level, setLevel] = useState(initialLevel);
  const [saved, setSaved] = useState(false);
  const [pending, startTransition] = useTransition();

  return (
    <div>
      <Label htmlFor="own-stem-level">{t("label")}</Label>
      <Select
        id="own-stem-level"
        value={level}
        disabled={pending}
        onChange={(e) => {
          const next = toOwnStemLevel(e.target.value);
          setLevel(next);
          setSaved(false);
          startTransition(async () => {
            await action(next);
            setSaved(true);
          });
        }}
      >
        {OWN_STEM_LEVELS.map((value) => (
          <option key={value} value={value}>
            {t(`levels.${value}`)}
          </option>
        ))}
      </Select>
      <p role="status" className="mt-1 h-4 text-xs text-success">
        {saved && !pending && t("saved")}
      </p>
    </div>
  );
}
