import Link from "next/link";
import { Layers } from "lucide-react";
import { useTranslations } from "next-intl";

const className =
  "inline-flex shrink-0 items-center gap-1 rounded-full bg-primary/15 px-2 py-0.5 text-xs font-medium text-primary";

/** Kennzeichen fuer getrennte Spuren mit deren Anzahl. Mit "href" oeffnet es den Uebungsmodus. */
export function StemBadge({ count, href }: { count: number; href?: string }) {
  const t = useTranslations("stems");
  const label = t("badge", { count });
  const content = (
    <>
      <Layers className="h-3.5 w-3.5" aria-hidden />
      <span aria-hidden>{count}</span>
      <span className="sr-only">{href ? t("badgeOpen", { count }) : label}</span>
    </>
  );
  return href ? (
    <Link href={href} title={t("badgeOpen", { count })} className={`${className} hover:bg-primary/25`}>
      {content}
    </Link>
  ) : (
    <span title={label} className={className}>
      {content}
    </span>
  );
}
