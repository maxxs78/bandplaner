import { NextResponse } from "next/server";
import { requireServerAdmin } from "@/lib/access";
import { prisma } from "@/lib/prisma";
import { buildBandBackupArchive } from "@/lib/band-backup-export";
import { logServerEvent } from "@/lib/server-log";

/**
 * Band-Backup fuer die Server-Administration (unabhaengig von einer
 * Mitgliedschaft). Bewusst eine eigene Route statt die Band-Route
 * /api/bands/[bandId]/backup aufzuweichen, die Band-Admins vorbehalten bleibt.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ bandId: string }> }) {
  const user = await requireServerAdmin();
  const { bandId } = await params;

  const exists = await prisma.band.findUnique({ where: { id: bandId }, select: { id: true } });
  if (!exists) return new NextResponse("Not found", { status: 404 });

  const { stream, filename } = await buildBandBackupArchive(bandId, user.id);
  await logServerEvent({ event: "BACKUP_DOWNLOADED", actorId: user.id, detail: filename });
  return new NextResponse(stream, {
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="${filename}"`,
    },
  });
}
