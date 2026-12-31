"use client";

import { useRef } from "react";
import { Maximize } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";

/** Video am Song. Das Vollbild gibt es auch in der Leiste des Browsers, dort aber oft versteckt. */
export function SongVideoPlayer({ src, filename }: { src: string; filename: string }) {
  const t = useTranslations("practice");
  const videoRef = useRef<HTMLVideoElement>(null);

  function openFullscreen() {
    const video = videoRef.current as (HTMLVideoElement & { webkitEnterFullscreen?: () => void }) | null;
    if (!video) return;
    if (document.fullscreenEnabled) void video.requestFullscreen().catch(() => {});
    // iPhone: nur das Video selbst kann Vollbild, und erst wenn es geladen ist.
    else if (video.readyState > 0) video.webkitEnterFullscreen?.();
  }

  return (
    <div className="mt-2">
      <video
        ref={videoRef}
        controls
        playsInline
        preload="metadata"
        src={src}
        aria-label={filename}
        className="max-h-80 w-full rounded-md bg-black"
      />
      <Button type="button" variant="secondary" size="sm" className="mt-2" onClick={openFullscreen}>
        <Maximize className="h-4 w-4" aria-hidden />
        {t("fullscreen")}
      </Button>
    </div>
  );
}
