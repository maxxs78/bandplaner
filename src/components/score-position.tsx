import { useTranslations } from "next-intl";
import { sectionsAt, type ScoreTimeline } from "@/lib/score/timeline";

/** Songteil, Takt und naechster Songteil an einer Stelle im Ablauf. */
export function ScorePosition({ timeline, bar, className }: { timeline: ScoreTimeline; bar: number; className?: string }) {
  const t = useTranslations("stage.score");
  const { current, next } = sectionsAt(timeline, bar);
  return (
    <p className={className}>
      {current && <span className="font-semibold text-foreground">{current}</span>}
      <span className="tabular-nums">{t("bar", { bar: bar + 1, total: timeline.bars.length })}</span>
      {next && <span>{t("nextSection", { name: next.name, bars: next.bars })}</span>}
    </p>
  );
}
