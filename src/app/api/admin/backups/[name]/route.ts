import { NextResponse } from "next/server";
import { createReadStream } from "fs";
import { stat } from "fs/promises";
import { Readable } from "stream";
import { requireServerAdmin } from "@/lib/access";
import { resolveBackupPath } from "@/lib/server-backups";
import { logServerEvent } from "@/lib/server-log";

/** Download eines Backups aus der Server-Backup-Ablage (nur Server-Admins). */
export async function GET(_request: Request, { params }: { params: Promise<{ name: string }> }) {
  const user = await requireServerAdmin();
  const name = decodeURIComponent((await params).name);
  // resolveBackupPath laesst nur einfache Dateinamen zu - name ist damit sicher
  // als Download-Name verwendbar (kein Pfad, keine Anfuehrungszeichen).
  const filePath = resolveBackupPath(name);
  if (!filePath) return new NextResponse("Not found", { status: 404 });

  let size: number;
  try {
    size = (await stat(filePath)).size;
  } catch {
    return new NextResponse("Not found", { status: 404 });
  }

  await logServerEvent({ event: "BACKUP_DOWNLOADED", actorId: user.id, detail: name });

  const stream = Readable.toWeb(createReadStream(filePath)) as ReadableStream<Uint8Array>;
  return new NextResponse(stream, {
    headers: {
      "Content-Type": "application/zip",
      "Content-Length": String(size),
      "Content-Disposition": `attachment; filename="${name}"`,
    },
  });
}
