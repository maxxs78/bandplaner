"use client";

import clsx from "clsx";
import { AudioLines, FileAudio, FileVideo } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import type { SyncPoints } from "@/lib/score/sync";

/** Audio- oder Videodatei des Songs, wie die Notenseite sie braucht. */
export type PracticeRecording = {
  id: string;
  filename: string;
  url: string;
  size: number;
  video: boolean;
  /** Sync-Punkte zu dieser Notendatei, null = nicht synchronisiert. */
  points: SyncPoints | null;
  /** Stattdessen mit dieser Notendatei synchronisiert. */
  otherScore: string | null;
  canSync: boolean;
};

/** "Aufnahmen" auf der Notenseite: womit die Noten abgespielt werden, und das Synchronisieren. */
export function RecordingList({
  embedded,
  recordings,
  active,
  disabled,
  onUse,
  onSync,
  onRemove,
}: {
  /** In der Notendatei steckt eine Aufnahme. */
  embedded: boolean;
  recordings: PracticeRecording[];
  /** ID der gewaehlten Aufnahme, null = die aus der Notendatei. */
  active: string | null;
  disabled: boolean;
  onUse: (id: string | null) => void;
  onSync: (recording: PracticeRecording) => void;
  onRemove: (recording: PracticeRecording) => void;
}) {
  const t = useTranslations("score.sync");
  const renderUse = (id: string | null, name: string) => (
    <Button
      type="button"
      variant="secondary"
      size="sm"
      disabled={disabled || active === id}
      aria-label={t("useFor", { filename: name })}
      onClick={() => onUse(id)}
    >
      {t(active === id ? "inUse" : "use")}
    </Button>
  );
  return (
    <div>
      <h2 className="text-sm font-semibold text-foreground">{t("recordings")}</h2>
      {!embedded && recordings.length === 0 && <p className="mt-1 text-xs text-muted">{t("noRecordings")}</p>}
      <ul className="mt-1 divide-y divide-border">
        {embedded && (
          <li className="flex flex-wrap items-center gap-x-3 gap-y-1.5 py-2">
            <AudioLines className="h-4 w-4 shrink-0 text-muted" aria-hidden />
            <span className="min-w-0 flex-1 basis-40 truncate text-sm text-foreground">{t("embedded")}</span>
            {recordings.some((r) => r.points) && renderUse(null, t("embedded"))}
          </li>
        )}
        {recordings.map((recording) => {
          const Icon = recording.video ? FileVideo : FileAudio;
          return (
            <li key={recording.id} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 py-2">
              <Icon className="h-4 w-4 shrink-0 text-muted" aria-hidden />
              <div className="min-w-0 flex-1 basis-40">
                <p className="truncate text-sm text-foreground">{recording.filename}</p>
                <p className={clsx("truncate text-xs", recording.points ? "text-primary" : "text-muted")}>
                  {recording.points
                    ? t("synced")
                    : recording.otherScore
                      ? t("syncedWith", { filename: recording.otherScore })
                      : t("notSynced")}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {recording.points && renderUse(recording.id, recording.filename)}
                {recording.canSync && (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={disabled}
                    aria-label={t(recording.points ? "editFor" : "startFor", { filename: recording.filename })}
                    onClick={() => onSync(recording)}
                  >
                    {t(recording.points ? "edit" : "start")}
                  </Button>
                )}
                {recording.canSync && recording.points && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={disabled}
                    className="text-danger"
                    aria-label={t("removeFor", { filename: recording.filename })}
                    onClick={() => onRemove(recording)}
                  >
                    {t("remove")}
                  </Button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
