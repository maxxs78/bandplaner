import { runDueReminders } from "@/lib/event-reminders";

const INTERVAL_MS = 15 * 60 * 1000;
const FIRST_RUN_MS = 60 * 1000;

/** Startet den Hintergrundlauf fuer Termin-Erinnerungen (einmal je Serverprozess). */
export function startReminderTimer() {
  const state = globalThis as unknown as { bandplanerReminderTimer?: NodeJS.Timeout };
  if (state.bandplanerReminderTimer) return;

  let running = false;
  const run = async () => {
    if (running) return;
    running = true;
    try {
      const sent = await runDueReminders();
      if (sent > 0) console.log(`[reminders] ${sent} Termin-Erinnerung(en) verschickt.`);
    } catch (error) {
      console.error("[reminders] Lauf fehlgeschlagen:", error);
    } finally {
      running = false;
    }
  };
  setTimeout(run, FIRST_RUN_MS).unref();
  state.bandplanerReminderTimer = setInterval(run, INTERVAL_MS);
  state.bandplanerReminderTimer.unref();
}
