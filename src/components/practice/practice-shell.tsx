"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { useTranslations } from "next-intl";
import { Select } from "@/components/ui/input";

export type PracticeFile = { id: string; filename: string; href: string };

/** Angaben zum Song, die der Uebungsmodus unabhaengig von der Art der Datei braucht. */
export type PracticeSong = {
  bandId: string;
  songId: string;
  title: string;
  /** Bandweit hinterlegte Tonart des Songs (freies Kurzschreibweise-Format, z. B. "Am"). */
  songKey: string | null;
  /** Abweichende Tonart, in der die Band den Song tatsaechlich spielt (Song.playedKey). */
  playedKey: string | null;
  backHref: string;
  /** Audio- und Notendateien des Songs, zwischen denen sich wechseln laesst. */
  files: PracticeFile[];
};

/** Rahmen des Uebungsmodus: Kopfzeile mit Dateiauswahl, darunter der Inhalt bis zum unteren Rand. */
export function PracticeShell({
  song,
  fileId,
  headerExtra,
  children,
}: {
  song: PracticeSong;
  fileId: string;
  headerExtra?: ReactNode;
  children: ReactNode;
}) {
  const t = useTranslations("practice");
  const router = useRouter();
  return (
    <div className="flex h-dvh flex-col bg-background">
      <header className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-border bg-surface px-3 py-2">
        <Link
          href={song.backHref}
          className="flex shrink-0 items-center gap-1.5 text-sm text-muted hover:text-foreground"
        >
          <ArrowLeft className="h-5 w-5" aria-hidden />
          <span className="sr-only sm:not-sr-only">{t("back")}</span>
        </Link>
        <h1 className="min-w-0 flex-1 basis-40 truncate font-semibold text-foreground">{song.title}</h1>
        <div className="flex min-w-0 max-w-full gap-2 empty:hidden max-sm:w-full">
          {song.files.length > 1 && (
            <Select
              aria-label={t("file")}
              value={fileId}
              onChange={(e) => {
                const next = song.files.find((f) => f.id === e.target.value);
                if (next) router.replace(next.href);
              }}
              className="min-w-0 sm:max-w-64"
            >
              {song.files.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.filename}
                </option>
              ))}
            </Select>
          )}
          {headerExtra}
        </div>
      </header>
      {children}
    </div>
  );
}
