import Link from "next/link";
import { Metronome } from "lucide-react";
import { useTranslations } from "next-intl";
import { buttonClassName } from "@/components/ui/button";

/**
 * Oeffnet das Buehnen-Metronom einer Setlist oder eines Songs. Nur einbinden,
 * wenn das Modul "Metronom" aktiv ist.
 */
export function StageMetronomeLink({
  href,
  variant = "secondary",
  className,
}: {
  href: string;
  variant?: "primary" | "secondary";
  className?: string;
}) {
  const t = useTranslations("stage");
  return (
    // Ohne Vorabladen: die Seite soll beim Oeffnen immer die aktuelle Reihenfolge holen.
    <Link href={href} prefetch={false} className={buttonClassName(variant, "sm", className)}>
      <Metronome className="h-4 w-4" />
      {t("open")}
    </Link>
  );
}
