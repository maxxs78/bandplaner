import { NextResponse } from "next/server";
import { createWriteStream } from "fs";
import { mkdir, rename, rm, copyFile } from "fs/promises";
import { pipeline } from "stream/promises";
import { Readable } from "stream";
import path from "path";
import { randomUUID } from "crypto";
import { requireServerAdmin } from "@/lib/access";
import { BACKUP_STAGING_ROOT } from "@/lib/band-backup-shared";
import { SERVER_BACKUP_DIR, backupTimestamp } from "@/lib/server-backups";
import { validateServerBackup } from "@/lib/server-backup";
import { logServerEvent } from "@/lib/server-log";

/**
 * Laedt ein Server-Backup in die Backup-Ablage hoch (gestreamt, da Server
 * Actions auf 30 MB begrenzt sind). Es wird nur geprueft und abgelegt -
 * eingespielt wird es erst, wenn es in der Ablage ausdruecklich (mit
 * Passwort) fuer den naechsten Neustart vorgemerkt wird.
 */
export async function POST(request: Request) {
  const user = await requireServerAdmin();
  if (!request.body) {
    return NextResponse.json({ error: "Keine Datei übermittelt." }, { status: 400 });
  }

  const tempPath = path.join(BACKUP_STAGING_ROOT, `server-upload-${randomUUID()}.zip`);
  await mkdir(path.dirname(tempPath), { recursive: true });
  try {
    await pipeline(Readable.fromWeb(request.body as import("stream/web").ReadableStream), createWriteStream(tempPath));
    const manifest = await validateServerBackup(tempPath);

    await mkdir(SERVER_BACKUP_DIR, { recursive: true });
    const name = `server-upload-${backupTimestamp()}.zip`;
    const target = path.join(SERVER_BACKUP_DIR, name);
    try {
      await rename(tempPath, target);
    } catch {
      await copyFile(tempPath, target);
    }
    await logServerEvent({ event: "BACKUP_UPLOADED", actorId: user.id, detail: name });
    return NextResponse.json({ name, createdAt: manifest.createdAt });
  } catch (err) {
    await logServerEvent({ event: "BACKUP_UPLOADED", failure: "error", actorId: user.id });
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Backup konnte nicht hochgeladen werden." },
      { status: 400 }
    );
  } finally {
    await rm(tempPath, { force: true }).catch(() => {});
  }
}
