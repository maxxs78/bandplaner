import Link from "next/link";
import { ListMusic } from "lucide-react";
import { useTranslations } from "next-intl";

/** Kennzeichen an einer Aufnahme, zu der die Noten mitlaufen; fuehrt zur Notenseite. */
export function SyncBadge({ href, scoreFilename }: { href?: string; scoreFilename: string }) {
  const t = useTranslations("score.sync");
  const className =
    "inline-flex shrink-0 items-center gap-1 rounded-full bg-primary/15 px-2 py-0.5 text-xs font-medium text-primary";
  const content = (
    <>
      <ListMusic className="h-3.5 w-3.5" aria-hidden />
      {t("synced")}
    </>
  );
  const title = t("syncedWith", { filename: scoreFilename });
  return href ? (
    <Link href={href} title={title} className={`${className} hover:underline`}>
      {content}
    </Link>
  ) : (
    <span title={title} className={className}>
      {content}
    </span>
  );
}
