"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import clsx from "clsx";
import { createScoreStrip, type ScoreStrip, type StageScore } from "@/lib/score/stage-score";
import type { ScoreView } from "@/lib/score/engine";

/** Anteil der Breite, an dem die gespielte Stelle steht. */
const MARKER = 0.25;
/** Kleiner werden die Noten nicht, wenn die Hoehe knapp ist (Anteil der Originalgroesse); dann laesst sich scrollen. */
const MIN_SIZE = 0.6;

/**
 * Laufendes Notenband. Bleibt auch bei Songs ohne Noten eingebunden (score null):
 * Die Notenbibliothek startet sonst neu, und das ginge ohne Verbindung schief.
 */
export function StageStrip({
  score,
  track,
  view,
  zoom,
  dark,
  evenBars,
  running,
  songPosition,
}: {
  score: StageScore | null;
  track: number;
  view: ScoreView;
  zoom: number;
  dark: boolean;
  evenBars: boolean;
  running: boolean;
  songPosition: () => number | null;
}) {
  const t = useTranslations("stage.score");
  const frameRef = useRef<HTMLDivElement>(null);
  const paperRef = useRef<HTMLDivElement>(null);
  const spaceRef = useRef<HTMLDivElement>(null);
  const cursorRef = useRef<HTMLDivElement>(null);
  const hostRef = useRef<HTMLDivElement>(null);
  const [strip, setStrip] = useState<ScoreStrip | null>(null);
  const [failed, setFailed] = useState(false);
  /** Zaehlt fertige Zeichnungen, 0 = noch keine fuer die aktuelle Auswahl. */
  const [rendered, setRendered] = useState(0);

  useEffect(() => {
    let created: ScoreStrip | null = null;
    let active = true;
    const fail = (e: unknown) => {
      console.error("[stage-strip]", e);
      if (active) setFailed(true);
    };
    createScoreStrip(hostRef.current!, {
      onRendered: () => active && setRendered((n) => n + 1),
      onError: fail,
    }).then((next) => {
      created = next;
      if (active) setStrip(next);
      else next.destroy();
    }, fail);
    return () => {
      active = false;
      created?.destroy();
    };
  }, []);

  useEffect(() => {
    if (strip && score) strip.show(score, track, { view, zoom, dark, evenBars });
  }, [strip, score, track, view, zoom, dark, evenBars]);

  useEffect(() => {
    if (!strip || !score) return;
    let frame = 0;
    let scale = 1;
    // Reicht die Hoehe nicht (Handy quer), werden die Noten so weit verkleinert, dass sie passen.
    const fit = () => {
      const [box, space, host] = [frameRef.current, spaceRef.current, hostRef.current];
      if (!box || !space || !host) return;
      const height = host.offsetHeight;
      if (!height) return;
      space.style.height = `${height}px`;
      scale = Math.min(1, Math.max(Math.min(1, MIN_SIZE / zoom), box.clientHeight / height));
      space.style.height = `${Math.floor(height * scale)}px`;
    };
    const place = () => {
      const position = strip.positionAt(songPosition() ?? 0);
      const [box, paper, cursor] = [frameRef.current, paperRef.current, cursorRef.current];
      if (!position || !box || !paper || !cursor) return;
      const marker = Math.round(box.clientWidth * MARKER);
      paper.style.transform = `translate3d(${marker - position.scroll * scale}px,0,0) scale(${scale})`;
      cursor.style.transform = `translate3d(${position.cursor}px,0,0)`;
    };
    const loop = () => {
      place();
      frame = requestAnimationFrame(loop);
    };
    const update = () => {
      fit();
      place();
    };
    update();
    if (running) loop();
    window.addEventListener("resize", update);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", update);
    };
  }, [strip, score, running, songPosition, rendered, zoom]);

  return (
    <>
      {failed && score && <p className="shrink-0 px-4 text-center text-sm text-warning">{t("stripFailed")}</p>}
      <div
        ref={frameRef}
        // isolate: alphaTab vergibt eigene Ebenen, die sonst ueber den Einstellungen laegen.
        className={clsx(
          "relative isolate w-full overflow-x-hidden overflow-y-auto",
          score && !failed ? "min-h-0 border-y border-border" : "invisible h-0"
        )}
        aria-hidden
      >
        <div ref={spaceRef} className="overflow-hidden">
          <div ref={paperRef} className="relative w-full origin-top-left will-change-transform">
            <div
              ref={cursorRef}
              className="pointer-events-none absolute inset-y-0 left-0 z-10 -ml-0.5 w-1 bg-primary opacity-70"
            />
            <div ref={hostRef} />
          </div>
        </div>
      </div>
      {/* Das Logo im Notenbild wandert mit den Noten hinaus, die Nennung muss aber sichtbar bleiben. */}
      {score && !failed && (
        <a
          href="https://alphatab.net"
          target="_blank"
          rel="noopener noreferrer"
          className="relative shrink-0 self-end px-2 text-[10px] leading-4 text-muted hover:underline"
        >
          {t("credit")}
        </a>
      )}
    </>
  );
}
