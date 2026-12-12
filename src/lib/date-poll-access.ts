import { canEditOwned, type PermissionContext } from "@/lib/band-permissions";

/**
 * Wer eine Terminumfrage festlegen, abschliessen oder loeschen darf - wie bei Terminen
 * (Bereich "events" der Rechte-Matrix): "Bearbeiten" erlaubt jede Umfrage, "Mitwirken"
 * nur die eigene; Admins/Finanzadmins duerfen immer. Bewusst getrennt von date-polls.ts,
 * damit Client-Komponenten dessen reine Hilfsfunktionen nutzen koennen, ohne Server-Code
 * mitzuziehen.
 */
export function canManagePoll(perms: PermissionContext, userId: string, poll: { createdById: string | null }) {
  return canEditOwned(perms, "events", poll.createdById, userId);
}
