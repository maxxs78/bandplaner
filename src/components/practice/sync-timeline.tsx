"use client";

import { useCallback, useEffect, useImperativeHandle, useRef, type PointerEvent, type Ref } from "react";
import clsx from "clsx";
import { useTranslations } from "next-intl";
import { PEAKS_PER_SEC } from "@/lib/score/recording-audio";
import type { Anchors } from "@/lib/score/sync";

const HEIGHT = 112;
/** Pixel je Sekunde. */
const MAX_ZOOM = 400;
/** Marken ohne Sync-Punkt zeigen ihre Nummer nur mit so viel Platz. */
const LABEL_WIDTH = 26;
const DRAG_THRESHOLD_PX = 4;

export type SyncTimelineHandle = { zoomBy(factor: number): void; zoomToFit(): void; reveal(ms: number): void };

/** Zeitleiste der Aufnahme mit Wellenform und verschiebbaren Taktmarken; alle Zeiten in Millisekunden. */
export function SyncTimeline({
  ref,
  media,
  times,
  anchors,
  selected,
  peaks,
  durationMs,
  label,
  markName,
  markLabel,
  onSeek,
  onSelect,
  onToggle,
  onMoveStart,
  onMove,
  onNudge,
}: {
  ref: Ref<SyncTimelineHandle>;
  media: HTMLMediaElement;
  /** Taktanfaenge und Songende. */
  times: number[];
  anchors: Anchors;
  selected: number | null;
  peaks: Float32Array | null;
  durationMs: number;
  label: string;
  /** Vollstaendige Bezeichnung einer Marke. */
  markName: (bar: number) => string;
  /** Kurze Beschriftung. */
  markLabel: (bar: number) => string;
  onSeek: (ms: number) => void;
  onSelect: (bar: number) => void;
  onToggle: (bar: number) => void;
  onMoveStart: () => void;
  onMove: (bar: number, ms: number) => void;
  onNudge: (bar: number, by: number) => void;
}) {
  const t = useTranslations("score.sync");
  const stripRef = useRef<HTMLDivElement>(null);
  const laneRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const zoomRef = useRef(60);
  const dragRef = useRef<{ bar: number; x: number; from: number; moved: boolean } | null>(null);
  // Nach eigenem Scrollen laeuft die Zeitleiste erst nach kurzer Pause wieder mit.
  const followAfter = useRef(0);
  // Platz auch fuer Takte hinter dem Ende der Aufnahme.
  const spanMs = Math.min(durationMs * 1.5, Math.max(durationMs, times[times.length - 1] ?? 0)) || 1000;

  /** Setzt Breite und Marken ohne React: Beim Zoomen waeren es sonst hunderte Elemente je Bild. */
  const place = useCallback(() => {
    const lane = laneRef.current;
    const strip = stripRef.current;
    if (!lane || !strip) return;
    const zoom = zoomRef.current;
    lane.style.width = `${Math.max(strip.clientWidth, (spanMs / 1000) * zoom + 24)}px`;
    let labelEnd = -Infinity;
    for (const mark of lane.querySelectorAll<HTMLElement>("[data-ms]")) {
      const x = (Number(mark.dataset.ms) / 1000) * zoom;
      const fixed = mark.dataset.set !== undefined;
      const dense = x - labelEnd < LABEL_WIDTH;
      mark.style.left = `${x}px`;
      mark.toggleAttribute("data-dense", dense && !fixed);
      if (!dense || fixed) labelEnd = x;
    }
  }, [spanMs]);

  const setZoom = useCallback(
    (value: number, at?: number) => {
      const strip = stripRef.current;
      if (!strip) return;
      const x = at ?? strip.clientWidth / 2;
      const sec = (strip.scrollLeft + x) / zoomRef.current;
      const fit = (strip.clientWidth - 24) / (spanMs / 1000);
      zoomRef.current = Math.min(MAX_ZOOM, Math.max(Math.min(fit, 60), value || fit));
      place();
      strip.scrollLeft = sec * zoomRef.current - x;
    },
    [spanMs, place]
  );

  useImperativeHandle(
    ref,
    () => ({
      zoomBy: (factor) => setZoom(zoomRef.current * factor),
      zoomToFit: () => setZoom(0),
      reveal(ms) {
        const strip = stripRef.current;
        if (!strip) return;
        const x = (ms / 1000) * zoomRef.current;
        if (x < strip.scrollLeft + 40 || x > strip.scrollLeft + strip.clientWidth - 40) {
          strip.scrollLeft = x - strip.clientWidth / 2;
        }
      },
    }),
    [setZoom]
  );

  useEffect(place);

  // Strg+Mausrad zoomt; React meldet das Mausrad nur passiv an.
  useEffect(() => {
    const strip = stripRef.current!;
    const handleWheel = (e: WheelEvent) => {
      followAfter.current = performance.now() + 3000;
      if (!e.ctrlKey) return;
      e.preventDefault();
      setZoom(zoomRef.current * (e.deltaY < 0 ? 1.2 : 1 / 1.2), e.clientX - strip.getBoundingClientRect().left);
    };
    strip.addEventListener("wheel", handleWheel, { passive: false });
    const observer = new ResizeObserver(place);
    observer.observe(strip);
    return () => {
      strip.removeEventListener("wheel", handleWheel);
      observer.disconnect();
    };
  }, [setZoom, place]);

  useEffect(() => {
    let frame = 0;
    const draw = () => {
      frame = requestAnimationFrame(draw);
      const strip = stripRef.current;
      const canvas = canvasRef.current;
      const g = canvas?.getContext("2d");
      const width = strip?.clientWidth ?? 0;
      if (!strip || !canvas || !g || width === 0) return;
      const zoom = zoomRef.current;
      const x = media.currentTime * zoom;
      if (!media.paused && !dragRef.current && performance.now() > followAfter.current) {
        if (x < strip.scrollLeft) strip.scrollLeft = x - width * 0.2;
        else if (x > strip.scrollLeft + width * 0.6) strip.scrollLeft = x - width * 0.6;
      }
      const left = strip.scrollLeft;
      const ratio = window.devicePixelRatio || 1;
      if (canvas.width !== Math.round(width * ratio)) {
        canvas.width = Math.round(width * ratio);
        canvas.height = HEIGHT * ratio;
        canvas.style.width = `${width}px`;
      }
      const styles = getComputedStyle(canvas);
      g.setTransform(ratio, 0, 0, ratio, 0, 0);
      g.clearRect(0, 0, width, HEIGHT);

      g.fillStyle = styles.getPropertyValue("--muted");
      g.font = "10px system-ui";
      const step = [1, 2, 5, 10, 15, 30, 60, 120].find((s) => s * zoom >= 60) ?? 300;
      for (let s = Math.floor(left / zoom / step) * step; s * zoom < left + width; s += step) {
        g.fillText(`${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`, s * zoom - left + 3, HEIGHT - 4);
      }
      if (peaks) {
        g.fillStyle = styles.getPropertyValue("--primary");
        g.globalAlpha = 0.45;
        for (let column = 0; column < width; column++) {
          const from = Math.floor(((column + left) / zoom) * PEAKS_PER_SEC);
          const to = Math.min(peaks.length, Math.max(from + 1, Math.floor(((column + left + 1) / zoom) * PEAKS_PER_SEC)));
          let value = 0;
          for (let k = from; k < to; k++) if (peaks[k] > value) value = peaks[k];
          if (value > 0) g.fillRect(column, 58 - value * 38, 1, Math.max(1, value * 76));
        }
        g.globalAlpha = 1;
      }
      g.fillStyle = styles.getPropertyValue("--danger");
      g.fillRect(x - left - 1, 18, 2, HEIGHT - 18);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [media, peaks]);

  function handleMove(e: PointerEvent<HTMLButtonElement>) {
    const drag = dragRef.current;
    if (!drag) return;
    const dx = e.clientX + stripRef.current!.scrollLeft - drag.x;
    if (!drag.moved) {
      if (Math.abs(dx) < DRAG_THRESHOLD_PX) return;
      drag.moved = true;
      onMoveStart();
    }
    onMove(drag.bar, drag.from + (dx / zoomRef.current) * 1000);
  }

  return (
    <div
      ref={stripRef}
      role="group"
      aria-label={label}
      onPointerDown={() => (followAfter.current = performance.now() + 3000)}
      className="relative overflow-x-auto overflow-y-hidden rounded-md border border-border bg-background"
    >
      <div
        ref={laneRef}
        className="relative cursor-pointer"
        style={{ height: HEIGHT }}
        onClick={(e) => {
          const x = e.clientX - e.currentTarget.getBoundingClientRect().left;
          onSeek(Math.min(durationMs, (x / zoomRef.current) * 1000));
        }}
      >
        <canvas ref={canvasRef} className="pointer-events-none sticky left-0 block" style={{ height: HEIGHT }} />
        {times.map((time, bar) => {
          // Gesetzte Punkte stehen dort, wo sie gesetzt wurden, auch bei gleichmaessigem Tempo.
          const ms = anchors.get(bar) ?? time;
          if (ms < 0 || ms > spanMs + 1) return null;
          const fixed = anchors.has(bar);
          return (
            <button
              key={bar}
              type="button"
              data-ms={ms}
              data-bar={bar}
              data-set={fixed ? "" : undefined}
              aria-label={markName(bar)}
              aria-pressed={bar === selected}
              title={`${markName(bar)}\n${t("markHint")}`}
              className={clsx(
                "group absolute top-0 -ml-[11px] h-full w-[22px] cursor-ew-resize touch-none outline-none",
                "before:absolute before:left-[10px] before:top-[18px] before:w-0.5",
                fixed ? "before:h-[94px] before:bg-primary" : "before:h-[22px] before:bg-muted/60",
                bar === selected && "z-10"
              )}
              onPointerDown={(e) => {
                if (e.button !== 0) return;
                e.stopPropagation();
                e.currentTarget.setPointerCapture(e.pointerId);
                dragRef.current = { bar, x: e.clientX + stripRef.current!.scrollLeft, from: ms, moved: false };
              }}
              onPointerMove={handleMove}
              onPointerUp={() => {
                const drag = dragRef.current;
                dragRef.current = null;
                if (drag?.moved) followAfter.current = performance.now() + 1500;
                else if (drag) onSelect(bar);
              }}
              onPointerCancel={() => (dragRef.current = null)}
              onClick={(e) => {
                e.stopPropagation();
                if (e.detail === 0) onSelect(bar);
              }}
              onDoubleClick={(e) => {
                e.stopPropagation();
                onToggle(bar);
              }}
              onKeyDown={(e) => {
                if (e.altKey || e.ctrlKey || e.metaKey) return;
                if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
                  onNudge(bar, (e.key === "ArrowLeft" ? -10 : 10) * (e.shiftKey ? 10 : 1));
                } else if (e.key === "ArrowUp" || e.key === "ArrowDown") {
                  const next = bar + (e.key === "ArrowUp" ? -1 : 1);
                  laneRef.current?.querySelector<HTMLElement>(`[data-bar="${next}"]`)?.focus();
                  if (next >= 0 && next < times.length) onSelect(next);
                } else if ((e.key === "Delete" || e.key === "Backspace") && fixed) {
                  onToggle(bar);
                } else return;
                e.preventDefault();
              }}
            >
              <span
                className={clsx(
                  "absolute left-1/2 top-0 -translate-x-1/2 whitespace-nowrap rounded px-1 text-[11px] leading-[18px] tabular-nums",
                  fixed ? "bg-primary font-semibold text-primary-foreground" : "text-muted",
                  bar === selected ? "outline-2 outline-foreground" : "group-data-dense:hidden",
                  "group-focus-visible:outline-2 group-focus-visible:outline-foreground"
                )}
              >
                {markLabel(bar)}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
