import { canManageBandContent, canManageContent } from "@/lib/access";
import type { Role } from "@/generated/prisma/client";

/**
 * Wer eine Terminumfrage festlegen, abschliessen oder loeschen darf - wie bei Terminen:
 * Admins/Finanzadmins duerfen jede Umfrage verwalten, alle anderen (ausser Gaesten) nur
 * ihre eigene. Bewusst getrennt von date-polls.ts, damit Client-Komponenten dessen
 * reine Hilfsfunktionen nutzen koennen, ohne Server-Code mitzuziehen.
 */
export function canManagePoll(
  role: Role,
  isFinanceAdmin: boolean,
  userId: string,
  poll: { createdById: string | null }
) {
  if (canManageBandContent(role, isFinanceAdmin)) return true;
  return canManageContent(role) && poll.createdById === userId;
}
