import { prisma } from "@/lib/prisma";
import { guessStemRole, toStemRole, type StemRole } from "@/lib/stem-roles";

/** Instrumente der Bandrollen einer Person, zur Vorbelegung ihrer Spur. */
export async function ownInstruments(bandId: string, userId: string): Promise<StemRole[]> {
  const roles = await prisma.bandLineupRole.findMany({
    where: { bandId, defaultAssigneeId: userId },
    orderBy: { order: "asc" },
    select: { name: true, stemRole: true },
  });
  const instruments = roles.map((r) => toStemRole(r.stemRole) ?? guessStemRole(r.name));
  return [...new Set(instruments.filter((r) => r !== "other"))];
}
