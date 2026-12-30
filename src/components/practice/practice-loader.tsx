"use client";

import dynamic from "next/dynamic";

/** Nur im Browser: Beide Ansichten brauchen Web Audio und zeichnen erst dort. */
export const AudioPracticeLoader = dynamic(
  () => import("@/components/practice/audio-practice").then((m) => m.AudioPractice),
  { ssr: false }
);
export const ScorePracticeLoader = dynamic(
  () => import("@/components/practice/score-practice").then((m) => m.ScorePractice),
  { ssr: false }
);
