import { createWriteStream } from "fs";
import { mkdir } from "fs/promises";
import path from "path";
import { Readable, Transform } from "stream";
import { pipeline } from "stream/promises";
import { randomUUID } from "crypto";
import { NextResponse } from "next/server";
import { getTranslations } from "next-intl/server";
import { deleteStoredFile, resolveStoredFilePath } from "@/lib/uploads";

/** Reicht bei 192 kbit/s fuer rund 60 Minuten. */
const MAX_MP3_BYTES = 90 * 1024 * 1024;

class UploadRejected extends Error {}

/** Laesst nur MP3-Daten bis zur Hoechstgroesse durch und zaehlt sie. */
function mp3Gate(onDone: (size: number) => void) {
  let head = Buffer.alloc(0);
  let size = 0;
  return new Transform({
    transform(chunk: Buffer, _encoding, callback) {
      size += chunk.length;
      if (size > MAX_MP3_BYTES) return callback(new UploadRejected("tooLarge"));
      if (head.length < 3) {
        head = Buffer.concat([head, chunk.subarray(0, 3)]);
        if (head.length >= 3 && !isMp3Start(head)) return callback(new UploadRejected("invalid"));
      }
      callback(null, chunk);
    },
    flush(callback) {
      if (head.length < 3) return callback(new UploadRejected("invalid"));
      onDone(size);
      callback();
    },
  });
}

function isMp3Start(head: Buffer) {
  return head.toString("latin1", 0, 3) === "ID3" || (head[0] === 0xff && (head[1] & 0xe0) === 0xe0);
}

/**
 * Speichert den Request-Body gestreamt als MP3-Datei und ruft danach "store" auf.
 * Schlaegt etwas fehl oder liefert "store" eine Fehlerantwort, bleibt keine Datei zurueck.
 */
export async function receiveMp3(
  request: Request,
  subdir: "stems" | "song-files",
  store: (storageKey: string, size: number) => Promise<NextResponse>
) {
  const t = await getTranslations("stems.errors");
  if (!request.body) return NextResponse.json({ error: t("invalid") }, { status: 400 });

  const storageKey = `${subdir}/${randomUUID()}.mp3`;
  const filePath = resolveStoredFilePath(storageKey);
  let size = 0;
  try {
    await mkdir(path.dirname(filePath), { recursive: true });
    await pipeline(
      Readable.fromWeb(request.body as import("stream/web").ReadableStream),
      mp3Gate((bytes) => (size = bytes)),
      createWriteStream(filePath)
    );
    const response = await store(storageKey, size);
    if (!response.ok) await deleteStoredFile(storageKey);
    return response;
  } catch (error) {
    await deleteStoredFile(storageKey);
    if (error instanceof UploadRejected) {
      return NextResponse.json({ error: t(error.message === "tooLarge" ? "tooLarge" : "invalid") }, { status: 400 });
    }
    console.error("MP3-Datei konnte nicht gespeichert werden:", error);
    return NextResponse.json({ error: t("uploadFailed") }, { status: 500 });
  }
}

export async function quotaExceededResponse(exceeded: { used: number; quota: number }) {
  const t = await getTranslations("bandFiles.actions");
  return NextResponse.json({ error: t("quotaExceeded", exceeded) }, { status: 413 });
}
