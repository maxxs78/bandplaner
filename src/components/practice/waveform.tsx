"use client";

import { useEffect, useRef, type PointerEvent } from "react";
import clsx from "clsx";

// Kleinste Ziehbewegung, die noch als Auswahl statt als einfacher Klick zum
// Springen gilt (in CSS-Pixeln der angezeigten Breite).
const DRAG_THRESHOLD_PX = 4;

type Range = { start: number; end: number };

/** Wellenform: Klick springt an die Stelle, Ziehen (Maus oder Finger) markiert einen Bereich. */
export function Waveform({
  peaks,
  duration,
  getPosition,
  getRange,
  onSeek,
  onSelect,
  label,
  className,
}: {
  peaks: Float32Array;
  /** Alle Zeiten in Sekunden. */
  duration: number;
  getPosition: () => number;
  getRange: () => Range | null;
  onSeek: (time: number) => void;
  onSelect: (start: number, end: number) => void;
  label: string;
  className?: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  // "anchor" ist der fest bleibende Startpunkt der Geste, "current" die aktuelle
  // Zeigerposition - der Bereich ist stets ihr Min/Max, damit auch ein
  // Zurueckziehen ueber den Anker hinaus korrekt bleibt.
  const dragRef = useRef<{ anchor: number; current: number } | null>(null);

  useEffect(() => {
    let frame = 0;
    const draw = () => {
      frame = requestAnimationFrame(draw);
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext("2d");
      if (!canvas || !ctx || duration <= 0) return;
      const { width, height } = canvas;
      const columns = peaks.length / 2;
      const styles = getComputedStyle(canvas);
      ctx.clearRect(0, 0, width, height);

      const drag = dragRef.current;
      const range = drag
        ? { start: Math.min(drag.anchor, drag.current), end: Math.max(drag.anchor, drag.current) }
        : getRange();
      if (range) {
        ctx.fillStyle = styles.getPropertyValue("--player-loop");
        ctx.fillRect((range.start / duration) * width, 0, ((range.end - range.start) / duration) * width, height);
      }

      const playedX = (getPosition() / duration) * width;
      const mid = height / 2;
      const played = styles.getPropertyValue("--player-played");
      const wave = styles.getPropertyValue("--player-wave");
      for (let i = 0; i < columns; i++) {
        const x = (i / columns) * width;
        ctx.fillStyle = x <= playedX ? played : wave;
        const min = peaks[i * 2];
        const max = peaks[i * 2 + 1];
        ctx.fillRect(x, mid + min * mid, Math.max(width / columns, 1), Math.max((max - min) * mid, 1));
      }
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [peaks, duration, getPosition, getRange]);

  function timeAt(e: PointerEvent<HTMLCanvasElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = rect.width > 0 ? (e.clientX - rect.left) / rect.width : 0;
    return Math.max(0, Math.min(ratio, 1)) * duration;
  }

  function finish(e: PointerEvent<HTMLCanvasElement>) {
    const drag = dragRef.current;
    dragRef.current = null;
    if (!drag) return;
    const start = Math.min(drag.anchor, drag.current);
    const end = Math.max(drag.anchor, drag.current);
    const width = e.currentTarget.getBoundingClientRect().width;
    if (width > 0 && end - start < (DRAG_THRESHOLD_PX / width) * duration) onSeek(drag.anchor);
    else onSelect(start, end);
  }

  return (
    <canvas
      ref={canvasRef}
      width={900}
      height={96}
      role="img"
      aria-label={label}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        const time = timeAt(e);
        dragRef.current = { anchor: time, current: time };
      }}
      onPointerMove={(e) => {
        if (dragRef.current) dragRef.current.current = timeAt(e);
      }}
      onPointerUp={finish}
      onPointerCancel={() => {
        dragRef.current = null;
      }}
      className={clsx(
        "w-full touch-none cursor-pointer rounded-md bg-surface [--player-loop:rgba(139,92,246,0.18)] [--player-played:#8b5cf6] [--player-wave:#c4b5fd]",
        className
      )}
    />
  );
}
