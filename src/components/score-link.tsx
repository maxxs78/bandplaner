import Link from "next/link";
import { FileMusic } from "lucide-react";
import { useTranslations } from "next-intl";
import { buttonClassName } from "@/components/ui/button";

/** "Noten oeffnen" an einer Notendatei. */
export function ScoreLink({ href, filename }: { href: string; filename: string }) {
  const t = useTranslations("score");
  return (
    <Link
      href={href}
      aria-label={t("openFor", { filename })}
      className={buttonClassName("secondary", "sm", "shrink-0 whitespace-nowrap")}
    >
      <FileMusic className="h-4 w-4" aria-hidden />
      {t("open")}
    </Link>
  );
}
