/**
 * Verbindet ein Audio- oder Videoelement mit der Notenbibliothek: Die Aufnahme
 * gibt die Zeit vor, die Noten folgen ihr.
 */
export type MediaOutput = {
  readonly media: HTMLMediaElement;
  /** Form, die die Notenbibliothek erwartet. */
  readonly handler: {
    readonly backingTrackDuration: number;
    playbackRate: number;
    masterVolume: number;
    seekTo(ms: number): void;
    play(): void;
    pause(): void;
  };
  destroy(): void;
};

const POSITION_INTERVAL_MS = 50;

export function createMediaOutput(
  media: HTMLMediaElement,
  events: {
    onTime: (ms: number) => void;
    /** Angehalten, auch von aussen (z. B. Kopfhoerer abgezogen). */
    onPause: () => void;
    /** Die Aufnahme ist zu Ende. */
    onEnded: () => void;
    onError: (error: unknown) => void;
  }
): MediaOutput {
  const abort = new AbortController();
  const { signal } = abort;
  let timer: number | null = null;
  // Safari verwirft eine Position, die vor dem Laden gesetzt wird.
  let pendingSeek: number | null = null;

  const report = () => events.onTime(media.currentTime * 1000);
  const stopReporting = () => {
    if (timer !== null) window.clearInterval(timer);
    timer = null;
  };

  media.addEventListener(
    "loadedmetadata",
    () => {
      if (pendingSeek !== null) media.currentTime = pendingSeek;
      pendingSeek = null;
    },
    { signal }
  );
  media.addEventListener(
    "play",
    () => {
      stopReporting();
      timer = window.setInterval(report, POSITION_INTERVAL_MS);
    },
    { signal }
  );
  media.addEventListener(
    "pause",
    () => {
      stopReporting();
      if (media.ended) return;
      report();
      events.onPause();
    },
    { signal }
  );
  media.addEventListener("ended", () => events.onEnded(), { signal });
  media.addEventListener("seeked", report, { signal });

  return {
    media,
    handler: {
      get backingTrackDuration() {
        return Number.isFinite(media.duration) ? media.duration * 1000 : 0;
      },
      get playbackRate() {
        return media.playbackRate;
      },
      set playbackRate(value) {
        media.playbackRate = value;
      },
      get masterVolume() {
        return media.volume;
      },
      set masterVolume(value) {
        media.volume = Math.min(1, Math.max(0, value));
      },
      seekTo(ms) {
        const time = Math.max(0, ms / 1000);
        if (media.readyState < HTMLMediaElement.HAVE_METADATA) pendingSeek = time;
        else media.currentTime = time;
      },
      play() {
        media.play().catch((error: unknown) => {
          // Sofort wieder angehalten - kein Fehler.
          if (!(error instanceof DOMException && error.name === "AbortError")) events.onError(error);
        });
      },
      pause() {
        media.pause();
      },
    },
    destroy() {
      abort.abort();
      stopReporting();
      media.pause();
    },
  };
}
