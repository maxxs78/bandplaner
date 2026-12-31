"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Maximize, Minimize, Pause, Play } from "lucide-react";
import { useTranslations } from "next-intl";
import clsx from "clsx";

const HIDE_AFTER_MS = 3000;
const buttonClass =
  "flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-black/60 text-white hover:bg-black/80 disabled:opacity-50";

/**
 * Rahmen um das Video neben den Noten, laesst sich auf Vollbild vergroessern.
 * Wo der Browser kein Vollbild kann (iPhone), fuellt das Video nur das Fenster.
 * Bedient wird weiter die Notenbibliothek, damit Noten und Klick mitlaufen.
 */
export function VideoFrame({
  playing,
  ready,
  canEnlarge,
  onPlayPause,
  timeline,
  className,
  children,
}: {
  playing: boolean;
  ready: boolean;
  canEnlarge: boolean;
  onPlayPause: () => void;
  timeline: ReactNode;
  className?: string;
  children: (large: boolean) => ReactNode;
}) {
  const t = useTranslations("practice");
  const frameRef = useRef<HTMLDivElement>(null);
  const [large, setLarge] = useState(false);
  const [controls, setControls] = useState(true);
  // Zaehlt Eingaben mit, damit jede die Bedienleiste wieder laenger zeigt.
  const [touched, setTouched] = useState(0);

  useEffect(() => {
    if (!large) return;
    const onChange = () => {
      if (!document.fullscreenElement) setLarge(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setLarge(false);
    };
    document.addEventListener("fullscreenchange", onChange);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("fullscreenchange", onChange);
      window.removeEventListener("keydown", onKey);
    };
  }, [large]);

  useEffect(() => {
    if (!large || !playing || !controls) return;
    const timer = window.setTimeout(() => setControls(false), HIDE_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, [large, playing, controls, touched]);

  async function enlarge() {
    setLarge(true);
    setControls(true);
    const frame = frameRef.current;
    if (!frame || !document.fullscreenEnabled) return;
    try {
      await frame.requestFullscreen();
      const video = frame.querySelector("video");
      if (!video || video.videoWidth <= video.videoHeight) return;
      // Nur auf Handys und Tablets moeglich.
      const orientation = screen.orientation as ScreenOrientation & { lock?: (type: string) => Promise<void> };
      await orientation.lock?.("landscape");
    } catch {
      // Dann fuellt das Video nur das Fenster bzw. dreht sich nicht mit.
    }
  }

  function shrink() {
    setLarge(false);
    if (document.fullscreenElement) void document.exitFullscreen();
  }

  const visible = controls || !playing;
  return (
    <div
      ref={frameRef}
      className={clsx(large ? "fixed inset-0 z-50 flex items-center justify-center bg-black" : ["relative", className])}
      onPointerMove={
        large
          ? (e) => {
              if (e.pointerType === "mouse") setControls(true);
              setTouched((n) => n + 1);
            }
          : undefined
      }
      onClick={large ? () => setControls(!visible) : undefined}
    >
      {children(large)}
      {!large && canEnlarge && (
        <button
          type="button"
          aria-label={t("fullscreen")}
          title={t("fullscreen")}
          onClick={() => void enlarge()}
          className={clsx(buttonClass, "absolute right-2 bottom-2")}
        >
          <Maximize className="h-5 w-5" aria-hidden />
        </button>
      )}
      {large && (
        <div
          onClick={(e) => {
            e.stopPropagation();
            setTouched((n) => n + 1);
          }}
          onFocus={() => setControls(true)}
          className={clsx(
            "absolute inset-x-0 bottom-0 flex items-center gap-3 bg-gradient-to-t from-black/80 to-transparent px-4 pt-8 pb-[max(1rem,env(safe-area-inset-bottom))] text-white transition-opacity",
            !visible && "pointer-events-none opacity-0"
          )}
        >
          <button
            type="button"
            aria-label={t(playing ? "pause" : "play")}
            disabled={!ready}
            onClick={onPlayPause}
            className={buttonClass}
          >
            {playing ? <Pause className="h-5 w-5" aria-hidden /> : <Play className="h-5 w-5" aria-hidden />}
          </button>
          <div className="min-w-0 flex-1">{timeline}</div>
          <button
            type="button"
            aria-label={t("exitFullscreen")}
            title={t("exitFullscreen")}
            onClick={shrink}
            className={buttonClass}
          >
            <Minimize className="h-5 w-5" aria-hidden />
          </button>
        </div>
      )}
    </div>
  );
}
