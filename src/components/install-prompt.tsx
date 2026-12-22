"use client";

import { useSyncExternalStore } from "react";

/** Nur Chromium-Browser (Android, Windows, macOS, Linux) kennen dieses Ereignis. */
export type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

let current: InstallPromptEvent | null = null;
const listeners = new Set<() => void>();

function set(event: InstallPromptEvent | null) {
  current = event;
  listeners.forEach((listener) => listener());
}

// Auf Modulebene statt in einem Effekt: Der Browser meldet sich nur einmal je
// Seitenaufruf, oft bevor das Profil ueberhaupt geoeffnet ist.
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    set(event as InstallPromptEvent);
  });
  window.addEventListener("appinstalled", () => set(null));
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useInstallPrompt() {
  const event = useSyncExternalStore(
    subscribe,
    () => current,
    () => null
  );
  return { event, clear: () => set(null) };
}

/** Liegt im Root-Layout, damit das Modul auf jeder Seite geladen ist. */
export function InstallPromptListener() {
  return null;
}
