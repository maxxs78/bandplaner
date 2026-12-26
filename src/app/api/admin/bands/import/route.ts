import { NextResponse } from "next/server";
import { mkdir, rm } from "fs/promises";
import { createWriteStream } from "fs";
import { pipeline } from "stream/promises";
import { Readable } from "stream";
import path from "path";
import { randomUUID } from "crypto";
import { requireServerAdmin } from "@/lib/access";
import { importBandBackupArchive } from "@/lib/band-backup-import";
import { logServerEvent } from "@/lib/server-log";
import { BACKUP_STAGING_ROOT, BandBackupImportError } from "@/lib/band-backup-shared";

/**
 * Stellt ein hochgeladenes Band-Backup durch die Server-Administration als
 * neue Band wieder her. Anders als /api/bands/import wird die importierende
 * Person dabei NICHT Mitglied - nur die urspruenglichen Mitglieder (mit ihren
 * Rollen) werden uebernommen.
 */
export async function POST(request: Request) {
  const user = await requireServerAdmin();
  if (!request.body) {
    return NextResponse.json({ error: "Keine Datei übermittelt." }, { status: 400 });
  }

  const tempZipPath = path.join(BACKUP_STAGING_ROOT, `admin-upload-${randomUUID()}.zip`);
  await mkdir(path.dirname(tempZipPath), { recursive: true });
  try {
    await pipeline(Readable.fromWeb(request.body as import("stream/web").ReadableStream), createWriteStream(tempZipPath));
    const result = await importBandBackupArchive(tempZipPath, user.id, { addImporterAsAdmin: false });
    await logServerEvent({ event: "BAND_RESTORED", actorId: user.id, detail: result.bandName });
    return NextResponse.json(result);
  } catch (err) {
    await logServerEvent({ event: "BAND_RESTORED", failure: "error", actorId: user.id });
    if (err instanceof BandBackupImportError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    console.error("Band-Wiederherstellung (Admin) fehlgeschlagen:", err);
    return NextResponse.json({ error: "Backup konnte nicht importiert werden." }, { status: 500 });
  } finally {
    await rm(tempZipPath, { force: true }).catch(() => {});
  }
}
