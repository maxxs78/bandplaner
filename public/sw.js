/*
 * Service Worker fuer Push-Benachrichtigungen. Bewusst ohne Zwischenspeicher:
 * alle Seiten sind anmeldepflichtig und sollen immer frisch vom Server kommen.
 */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    // Unlesbare Nachricht: trotzdem anzeigen, sonst entzieht der Browser die Erlaubnis.
  }
  event.waitUntil(
    self.registration.showNotification(data.title || "Bandplaner", {
      body: data.body || "",
      icon: "/icons/icon-192.png",
      badge: "/icons/badge-96.png",
      data: { path: data.path || "/" },
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  let target = new URL((event.notification.data && event.notification.data.path) || "/", self.location.origin);
  if (target.origin !== self.location.origin) target = new URL("/", self.location.origin);
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: "window" });
      for (const client of windows) {
        try {
          await client.focus();
          await client.navigate(target.href);
          return;
        } catch {
          // Fenster laesst sich nicht steuern - naechstes probieren bzw. neu oeffnen.
        }
      }
      await self.clients.openWindow(target.href);
    })()
  );
});
