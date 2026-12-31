import { createWriteStream } from "fs";
import { mkdir } from "fs/promises";
import path from "path";
import { Readable, Transform } from "stream";
import { pipeline } from "stream/promises";
import { randomUUID } from "crypto";
import { NextResponse } from "next/server";
import { getTranslations } from "next-intl/server";
import { deleteStoredFile, resolveStoredFilePath } from "@/lib/uploads";

class UploadRejected extends Error {}

type Gate = {
  maxBytes: number;
  /** Anzahl der Bytes am Dateianfang, die isValidStart braucht. */
  headBytes: number;
  isValidStart: (head: Buffer) => boolean;
};

/** Laesst nur Daten des erwarteten Formats bis zur Hoechstgroesse durch und zaehlt sie. */
function gateStream({ maxBytes, headBytes, isValidStart }: Gate, onDone: (size: number) => void) {
  let head = Buffer.alloc(0);
  let size = 0;
  return new Transform({
    transform(chunk: Buffer, _encoding, callback) {
      size += chunk.length;
      if (size > maxBytes) return callback(new UploadRejected("tooLarge"));
      if (head.length < headBytes) {
        head = Buffer.concat([head, chunk.subarray(0, headBytes - head.length)]);
        if (head.length >= headBytes && !isValidStart(head)) return callback(new UploadRejected("invalid"));
      }
      callback(null, chunk);
    },
    flush(callback) {
      if (head.length < headBytes) return callback(new UploadRejected("invalid"));
      onDone(size);
      callback();
    },
  });
}

/**
 * Speichert den Request-Body gestreamt als Datei und ruft danach "store" auf.
 * Schlaegt etwas fehl oder liefert "store" eine Fehlerantwort, bleibt keine Datei zurueck.
 */
export async function receiveUpload(
  request: Request,
  { subdir, extension, messages, ...gate }: Gate & {
    subdir: "stems" | "song-files" | "band-files";
    extension: string;
    messages: { invalid: string; tooLarge: string; failed: string };
  },
  store: (storageKey: string, size: number) => Promise<NextResponse>
) {
  if (!request.body) return NextResponse.json({ error: messages.invalid }, { status: 400 });

  const storageKey = `${subdir}/${randomUUID()}.${extension}`;
  const filePath = resolveStoredFilePath(storageKey);
  let size = 0;
  try {
    await mkdir(path.dirname(filePath), { recursive: true });
    await pipeline(
      Readable.fromWeb(request.body as import("stream/web").ReadableStream),
      gateStream(gate, (bytes) => (size = bytes)),
      createWriteStream(filePath)
    );
    const response = await store(storageKey, size);
    if (!response.ok) await deleteStoredFile(storageKey);
    return response;
  } catch (error) {
    await deleteStoredFile(storageKey);
    if (error instanceof UploadRejected) {
      return NextResponse.json(
        { error: error.message === "tooLarge" ? messages.tooLarge : messages.invalid },
        { status: 400 }
      );
    }
    console.error("Datei konnte nicht gespeichert werden:", error);
    return NextResponse.json({ error: messages.failed }, { status: 500 });
  }
}

export async function quotaExceededResponse(exceeded: { used: number; quota: number }) {
  const t = await getTranslations("bandFiles.actions");
  return NextResponse.json({ error: t("quotaExceeded", exceeded) }, { status: 413 });
}
