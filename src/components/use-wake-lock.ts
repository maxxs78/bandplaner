import { useEffect, useState, useSyncExternalStore } from "react";

const noopSubscribe = () => () => {};

/** Haelt das Display wach, solange die Seite sichtbar und `enabled` gesetzt ist; false = nicht moeglich. */
export function useWakeLock(enabled = true) {
  // Gibt es nur ueber HTTPS (und auf localhost). Beim Server-Rendern unbekannt
  // -> als vorhanden annehmen, damit der Hinweis nicht kurz aufblitzt.
  const supported = useSyncExternalStore(noopSubscribe, () => "wakeLock" in navigator, () => true);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!supported || !enabled) return;
    let lock: WakeLockSentinel | null = null;
    let active = true;
    const request = async () => {
      if (document.visibilityState !== "visible" || (lock && !lock.released)) return;
      try {
        const next = await navigator.wakeLock.request("screen");
        if (!active) {
          void next.release();
          return;
        }
        lock = next;
        setFailed(false);
      } catch {
        // z. B. Energiesparmodus. Wurde die Seite nur verdeckt, folgt beim
        // naechsten Einblenden ein neuer Versuch.
        if (active && document.visibilityState === "visible") setFailed(true);
      }
    };
    void request();
    document.addEventListener("visibilitychange", request);
    return () => {
      active = false;
      document.removeEventListener("visibilitychange", request);
      void lock?.release();
    };
  }, [supported, enabled]);
  return supported && !failed;
}
