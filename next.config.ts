import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const nextConfig: NextConfig = {
  experimental: {
    // Kein automatisch erzeugter Abschnitt in AGENTS.md, der KI-Assistenten zu
    // Next.js-Upgrades auffordert - Upgrades werden hier bewusst angestossen.
    agentUpgrade: false,
    // Server Actions default to a 1 MB body limit, far below the 25 MB
    // max file size allowed for song file uploads (see src/lib/uploads.ts).
    // Larger files (band files, song videos, stems) use their own API routes.
    serverActions: {
      bodySizeLimit: "30mb",
    },
  },
  // Laeuft nur auf dem Server und soll unveraendert aus node_modules geladen werden.
  serverExternalPackages: ["web-push"],
  async headers() {
    return [
      {
        // Aenderungen am Service Worker sollen sofort ankommen.
        source: "/sw.js",
        headers: [{ key: "Cache-Control", value: "no-cache, no-store, must-revalidate" }],
      },
    ];
  },
  webpack: (config) => {
    // Deterministische, gehashte Modul-IDs koennen bei diesem Modulgraphen
    // kollidieren: der Server-Build hat vereinzelt "use client"-Komponenten
    // (bandNav, copyLinkButton, practicePlayer) erzeugt, deren Code zwar im
    // Client-Bundle landet, aber nicht im React Client Manifest eingetragen
    // wurde ("Could not find the module ... in the React Client Manifest") -
    // reproduzierbar bei jedem Build, nicht durch Cache verursacht. Benannte
    // Modul-IDs vermeiden Hash-Kollisionen, auf Kosten minimal groesserer
    // Chunk-Bezeichner, was fuer diese App irrelevant ist.
    config.optimization.moduleIds = "named";
    return config;
  },
  async rewrites() {
    // Next.js liefert public/-Dateien, die erst nach dem Build (also durch
    // Server Actions wie storeRemoteImage/saveUploadedImage) hinzukommen, im
    // Produktionsmodus nicht zuverlaessig aus - betroffen waeren Profil-,
    // Band- und Song-Coverbilder. Die eigene Route liest stattdessen bei
    // jedem Request frisch von der Platte (siehe src/app/api/uploads).
    return [{ source: "/uploads/:path*", destination: "/api/uploads/:path*" }];
  },
};

// Kein URL-Locale-Routing (kein [locale]-Segment) - die Sprache wird stattdessen
// pro Request in src/i18n/request.ts aus Profil/Cookie/Accept-Language ermittelt.
const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

export default withNextIntl(nextConfig);
