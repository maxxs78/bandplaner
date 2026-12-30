"use client";

import dynamic from "next/dynamic";

/** Nur im Browser: Die Notenseite liest gemerkte Einstellungen und zeichnet erst dort. */
export const ScoreViewLoader = dynamic(() => import("@/components/score-view").then((m) => m.ScoreView), {
  ssr: false,
});
