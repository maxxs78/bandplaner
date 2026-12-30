import { AudioLines, Music } from "lucide-react";
import { useTranslations } from "next-intl";
import { StemBadge } from "@/components/stems/stem-badge";

export type SongFileCounts = {
  audioCount: number;
  /** Eine Notendatei enthaelt die Originalaufnahme. */
  embeddedAudio: boolean;
  scoreCount: number;
  /** Anzahl getrennter Spuren, 0 = keine. */
  stemCount: number;
};

/** Zeigt in der Songuebersicht, was am Song hinterlegt ist: Audio, Noten, Spuren. */
export function SongFileBadges({ audioCount, embeddedAudio, scoreCount, stemCount }: SongFileCounts) {
  const t = useTranslations("songs.fileBadges");
  const audio = [audioCount > 0 && t("audio", { count: audioCount }), embeddedAudio && t("embeddedAudio")]
    .filter(Boolean)
    .join(", ");
  return (
    <>
      {audio && <FileBadge icon={AudioLines} label={audio} />}
      {scoreCount > 0 && <FileBadge icon={Music} label={t("score", { count: scoreCount })} />}
      {stemCount > 0 && <StemBadge count={stemCount} />}
    </>
  );
}

function FileBadge({ icon: Icon, label }: { icon: typeof AudioLines; label: string }) {
  return (
    <span
      title={label}
      className="inline-flex shrink-0 items-center rounded-full bg-primary/15 px-2 py-1 text-primary"
    >
      <Icon className="h-3.5 w-3.5" aria-hidden />
      <span className="sr-only">{label}</span>
    </span>
  );
}
