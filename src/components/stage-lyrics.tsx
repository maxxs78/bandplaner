"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import clsx from "clsx";
import { lyricAt, type LyricLine, type LyricPlace } from "@/lib/score/lyrics";
import type { ScoreTimeline } from "@/lib/score/timeline";
import type { LyricsHighlight } from "@/components/use-metronome";

/** Platzbedarf in Schriftgroessen: aktuelle Zeile mit Songteil und jede weitere Zeile. */
const CURRENT_HEIGHT = 2.1;
const OTHER_HEIGHT = 1.3;

/**
 * Mitlaufender Liedtext. Die aktuelle Zeile bleibt auf derselben Hoehe stehen,
 * back und ahead bestimmen, wie viele Zeilen davor und danach zu sehen sind.
 * highlight: nur die Zeile, ein mitwachsender Strich unter dem gesungenen Teil oder
 * gesungene Silben farbig und die klingende unterstrichen.
 * withNotes: Darunter laeuft das Notenband. Auf dem Handy quer reicht die Hoehe
 * nicht fuer beides, dort bleiben die Noten.
 */
export function StageLyrics({
  lines,
  timeline,
  back,
  ahead,
  zoom,
  highlight,
  withNotes,
  running,
  songPosition,
}: {
  lines: LyricLine[];
  timeline: ScoreTimeline;
  back: number;
  ahead: number;
  zoom: number;
  highlight: LyricsHighlight;
  withNotes: boolean;
  running: boolean;
  songPosition: () => number | null;
}) {
  const t = useTranslations("stage.score");
  const boxRef = useRef<HTMLDivElement>(null);
  const rollRef = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState<(LyricPlace & { wait: number }) | null>(null);

  useEffect(() => {
    let frame = 0;
    const update = () => {
      const time = songPosition() ?? 0;
      const at = lyricAt(lines, time);
      let wait = 0;
      if (at && !at.over && time < lines[at.line].start) {
        const bar = timeline.bars.findIndex((b) => time < b.end);
        wait = Math.max(0, lines[at.line].bar - Math.max(0, bar));
      }
      setPlace((prev) =>
        at &&
        prev?.line === at.line &&
        prev.syllable === at.syllable &&
        prev.sounding === at.sounding &&
        prev.over === at.over &&
        prev.wait === wait
          ? prev
          : at && { ...at, wait }
      );
      if (running) frame = requestAnimationFrame(update);
    };
    frame = requestAnimationFrame(update);
    return () => cancelAnimationFrame(frame);
  }, [lines, timeline, running, songPosition]);

  const current = place?.line ?? 0;
  useLayoutEffect(() => {
    const [box, roll] = [boxRef.current, rollRef.current];
    if (!box || !roll) return;
    // Die Zeile steht so, dass Rueckblick und Vorschau gleich gut Platz haben.
    const share = (back * OTHER_HEIGHT + CURRENT_HEIGHT / 2) / (CURRENT_HEIGHT + (back + ahead) * OTHER_HEIGHT);
    const put = () => {
      const row = roll.children[current] as HTMLElement | undefined;
      if (row) roll.style.transform = `translateY(${Math.round(box.clientHeight * share - row.offsetTop - row.offsetHeight / 2)}px)`;
    };
    put();
    const observer = new ResizeObserver(put);
    observer.observe(box);
    observer.observe(roll);
    return () => observer.disconnect();
  }, [current, back, ahead, zoom, lines]);

  // Auch bei grosser Schrift sollen alle gewuenschten Zeilen in die Hoehe passen.
  const fitting = 100 / (CURRENT_HEIGHT + (back + ahead) * OTHER_HEIGHT);
  return (
    <div className={clsx("relative flex min-h-24 flex-[2] flex-col border-y border-border", withNotes && "short:hidden")}>
      <p className="absolute top-1 right-3 z-10 rounded bg-background px-1 text-sm font-medium text-warning tabular-nums sm:text-lg">
        {place && place.wait > 1 ? t("lyricsEntry", { bars: place.wait }) : ""}
      </p>
      <div ref={boxRef} className="relative min-h-0 flex-1 overflow-hidden" style={{ containerType: "size" }}>
        <div
          ref={rollRef}
          className="absolute inset-x-0 top-0 px-4 text-center transition-transform duration-300 motion-reduce:transition-none"
          style={{ fontSize: `max(0.9rem, min(${zoom} * clamp(1.25rem, 6cqw, 3.5rem), ${fitting}cqh))` }}
        >
          {lines.map((line, i) => {
            const distance = i - current;
            const active = distance === 0 && !place?.over;
            const hidden = distance < -back || distance > ahead;
            return (
              <div
                key={i}
                aria-hidden={hidden || undefined}
                aria-current={active ? "true" : undefined}
                className={clsx(
                  "py-[0.15em] transition-opacity duration-300 motion-reduce:transition-none",
                  hidden && "opacity-0",
                  !active && "text-muted"
                )}
              >
                {line.section && <span className="block text-[0.45em] leading-tight font-medium text-muted">{line.section}</span>}
                <span
                  className={clsx("block leading-tight text-balance", active ? "font-bold" : distance > 0 ? "font-medium" : "opacity-70")}
                  style={{ fontSize: active ? undefined : "0.7em" }}
                >
                  {line.syllables.map((s, k) => {
                    const last = place?.syllable ?? -1;
                    const space = !s.joined && " ";
                    const sung = active && k <= last;
                    const underlined =
                      sung && (highlight === "progress" || (highlight === "syllable" && k === last && place?.sounding));
                    return (
                      <span key={k}>
                        <span
                          className={clsx(
                            sung && highlight === "syllable" && "text-primary",
                            underlined && "underline decoration-primary decoration-[0.08em] underline-offset-[0.15em]"
                          )}
                        >
                          {s.text}
                          {/* Zwischen gesungenen Woertern laeuft der Strich durch. */}
                          {k < last && space}
                        </span>
                        {k >= last && space}
                      </span>
                    );
                  })}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
