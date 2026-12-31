import Link from "next/link";
import { Link2 } from "lucide-react";
import { useTranslations } from "next-intl";

/** Gegenstuecke einer synchronisierten Datei und die Adresse der Notenseite. */
export type SyncBadgeInfo = { names: string[]; href?: string };

/** Kennzeichen an synchronisierten Aufnahmen und Notendateien; der Hinweis nennt, womit. */
export function SyncBadge({ names, href }: SyncBadgeInfo) {
  const t = useTranslations("score.sync");
  const className =
    "inline-flex shrink-0 items-center gap-1 rounded-full bg-primary/15 px-2 py-0.5 text-xs font-medium text-primary";
  const title = t("badgeTitle", { names: names.join(", ") });
  const content = (
    <>
      <Link2 className="h-3.5 w-3.5" aria-hidden />
      <span aria-hidden>{t("badge")}</span>
      <span className="sr-only">{title}</span>
    </>
  );
  return href ? (
    <Link href={href} title={title} className={`${className} hover:bg-primary/25`}>
      {content}
    </Link>
  ) : (
    <span title={title} className={className}>
      {content}
    </span>
  );
}
