import { AudioLines } from "lucide-react";
import { useTranslations } from "next-intl";

/** Kennzeichen an Notendateien, in denen eine Originalaufnahme steckt. */
export function ScoreAudioBadge() {
  const t = useTranslations("score");
  return (
    <span
      title={t("hasAudioTitle")}
      className="inline-flex shrink-0 items-center gap-1 rounded-full bg-primary/15 px-2 py-0.5 text-xs font-medium text-primary"
    >
      <AudioLines className="h-3.5 w-3.5" aria-hidden />
      {t("hasAudio")}
    </span>
  );
}
