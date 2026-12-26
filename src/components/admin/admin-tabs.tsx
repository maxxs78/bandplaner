"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import clsx from "clsx";

const TABS = [
  { href: "/admin", key: "settings" },
  { href: "/admin/bands", key: "bands" },
  { href: "/admin/backups", key: "backups" },
  { href: "/admin/logs", key: "logs" },
  { href: "/admin/update", key: "update" },
] as const;

export function AdminTabs({ updateAvailable }: { updateAvailable: boolean }) {
  const pathname = usePathname();
  const t = useTranslations("admin.tabs");

  return (
    // Grundlinie als Inset-Schatten statt border-b + -mb-px: sonst ragen die Tabs
    // 1 px heraus und overflow-x-auto zeigt eine Scrollleiste.
    <nav className="flex gap-1 overflow-x-auto shadow-[inset_0_-1px_0_var(--color-border)]">
      {TABS.map((tab) => {
        const active = tab.href === "/admin" ? pathname === "/admin" : pathname.startsWith(tab.href);
        return (
          <Link
            key={tab.href}
            href={tab.href}
            className={clsx(
              "inline-flex items-center whitespace-nowrap border-b-2 px-3 py-2 text-sm font-medium",
              active
                ? "border-primary text-foreground"
                : "border-transparent text-muted hover:text-foreground"
            )}
          >
            {t(tab.key)}
            {tab.key === "update" && updateAvailable && (
              <span
                className="ml-1.5 h-2 w-2 shrink-0 rounded-full bg-primary"
                aria-label={t("updateAvailable")}
              />
            )}
          </Link>
        );
      })}
    </nav>
  );
}
