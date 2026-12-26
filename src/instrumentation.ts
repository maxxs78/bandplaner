/**
 * Wird einmal beim Start des Servers aufgerufen. Startet den Hintergrundlauf
 * fuer Termin-Erinnerungen und das Aufraeumen der Server-Protokolle; ein externer Zeitplaner (cron) ist nicht noetig.
 * Der Import muss innerhalb der Bedingung stehen: Next uebersetzt diese Datei
 * auch fuer die Edge-Umgebung, in der es keine Node-Module gibt.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { startReminderTimer } = await import("@/lib/reminder-timer");
    startReminderTimer();
    const { startServerLogMaintenance } = await import("@/lib/server-log");
    startServerLogMaintenance();
  }
}
