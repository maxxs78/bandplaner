import Link from "next/link";
import { Scissors, SlidersHorizontal } from "lucide-react";
import { useTranslations } from "next-intl";
import { buttonClassName } from "@/components/ui/button";

/**
 * Schlankes <audio>-Element, das die Datei streamt. Der Uebungsmodus hat eine
 * eigene Seite - er muss die Datei komplett dekodiert im Speicher halten (grob
 * 20 MB je Minute Stereo), was man nicht jeder Wiedergabe aufbuerden will.
 */
export function SongAudioPlayer({
  src,
  filename,
  practiceHref,
  separateHref,
}: {
  src: string;
  filename: string;
  practiceHref: string;
  /** Trennseite; nur mit dem passenden Recht. */
  separateHref?: string;
}) {
  const t = useTranslations("songs.audioPlayer");
  const tStems = useTranslations("stems.separate");
  return (
    <div className="flex flex-wrap items-center gap-2">
      <audio controls preload="metadata" src={src} className="h-9 min-w-0 flex-1" aria-label={filename}>
        {t("unsupported")}
      </audio>
      <Link href={practiceHref} className={buttonClassName("secondary", "sm")}>
        <SlidersHorizontal className="h-4 w-4" aria-hidden />
        {t("practiceMode")}
      </Link>
      {separateHref && (
        <Link href={separateHref} className={buttonClassName("secondary", "sm")}>
          <Scissors className="h-4 w-4" aria-hidden />
          {tStems("title")}
        </Link>
      )}
    </div>
  );
}
