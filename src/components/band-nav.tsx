"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutDashboard, Calendar, CalendarCheck, Music, ListMusic, Folder, Package, Wallet, Users, MapPin, MessageCircle } from "lucide-react";
import { useTranslations } from "next-intl";
import clsx from "clsx";

export function BandNav({
  bandId,
  showEquipment = true,
  showFinance = false,
  showLocations = false,
  showChat = false,
  hasUnreadChat = false,
  hasPendingPoll = false,
}: {
  bandId: string;
  showEquipment?: boolean;
  showFinance?: boolean;
  showLocations?: boolean;
  showChat?: boolean;
  hasUnreadChat?: boolean;
  /** Offene Terminumfrage, bei der noch Antworten der Person fehlen - Hinweispunkt am Kalender-Tab. */
  hasPendingPoll?: boolean;
}) {
  const pathname = usePathname();
  const t = useTranslations("bandNav");
  const tabs = [
    { href: "", label: t("overview"), icon: LayoutDashboard },
    { href: "/calendar", label: t("calendar"), icon: Calendar },
    { href: "/availability", label: t("availability"), icon: CalendarCheck },
    { href: "/songs", label: t("songs"), icon: Music },
    { href: "/setlists", label: t("setlists"), icon: ListMusic },
    { href: "/files", label: t("files"), icon: Folder },
    { href: "/equipment", label: t("equipment"), icon: Package },
    { href: "/locations", label: t("locations"), icon: MapPin },
    { href: "/finance", label: t("finance"), icon: Wallet },
    { href: "/chat", label: t("chat"), icon: MessageCircle },
    { href: "/members", label: t("band"), icon: Users },
  ];
  const base = `/bands/${bandId}`;
  const visibleTabs = tabs.filter(
    (tab) =>
      (showEquipment || tab.href !== "/equipment") &&
      (showFinance || tab.href !== "/finance") &&
      (showLocations || tab.href !== "/locations") &&
      (showChat || tab.href !== "/chat")
  );

  return (
    <nav className="flex gap-1 overflow-x-auto border-b border-border">
      {visibleTabs.map((tab) => {
        const href = `${base}${tab.href}`;
        const active =
          tab.href === "" ? pathname === base : pathname.startsWith(href);
        return (
          <Link
            key={tab.href}
            href={href}
            className={clsx(
              "relative inline-flex items-center gap-1.5 whitespace-nowrap border-b-2 px-3 py-2.5 text-sm font-medium transition",
              active
                ? "border-primary text-primary"
                : "border-transparent text-muted hover:text-foreground"
            )}
          >
            <span className="relative inline-flex">
              <tab.icon className="h-4 w-4" />
              {((tab.href === "/chat" && hasUnreadChat) || (tab.href === "/calendar" && hasPendingPoll)) && (
                <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-primary" />
              )}
            </span>
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
