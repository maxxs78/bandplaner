import { createReadStream } from "fs";
import { stat } from "fs/promises";
import { NextResponse } from "next/server";
import { uploadedFileHeaders } from "@/lib/file-headers";
import { resolveStoredFilePath } from "@/lib/uploads";

/**
 * Liefert eine hochgeladene Datei aus; den Zugriff prueft die aufrufende Route.
 * Unterstuetzt HTTP-Range-Requests (206), damit in Audio und Video gesprungen
 * werden kann - ohne das laedt der Browser bei jedem Sprung die komplette Datei
 * neu oder kann gar nicht erst spulen. Gestreamt statt komplett in den Speicher
 * geladen, damit auch grosse Dateien den Server nicht belasten.
 */
export async function storedFileResponse(
  request: Request,
  file: { storageKey: string; filename: string },
  cacheControl: string
) {
  const filePath = resolveStoredFilePath(file.storageKey);
  let fileSize: number;
  try {
    fileSize = (await stat(filePath)).size;
  } catch {
    return new NextResponse("Not found", { status: 404 });
  }

  const baseHeaders: Record<string, string> = {
    ...uploadedFileHeaders(file.storageKey, file.filename),
    "Accept-Ranges": "bytes",
    "Cache-Control": cacheControl,
  };

  const range = request.headers.get("range");
  if (range) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(range.trim());
    if (!match || (match[1] === "" && match[2] === "")) {
      return new NextResponse("Range Not Satisfiable", {
        status: 416,
        headers: { "Content-Range": `bytes */${fileSize}` },
      });
    }

    // Suffix-Form ("bytes=-500") liefert die letzten n Bytes.
    const start = match[1] === "" ? Math.max(fileSize - Number(match[2]), 0) : Number(match[1]);
    const end = match[1] === "" || match[2] === "" ? fileSize - 1 : Number(match[2]);

    if (start >= fileSize || end < start) {
      return new NextResponse("Range Not Satisfiable", {
        status: 416,
        headers: { "Content-Range": `bytes */${fileSize}` },
      });
    }

    const cappedEnd = Math.min(end, fileSize - 1);
    const stream = createReadStream(filePath, { start, end: cappedEnd });
    return new NextResponse(stream as unknown as ReadableStream, {
      status: 206,
      headers: {
        ...baseHeaders,
        "Content-Range": `bytes ${start}-${cappedEnd}/${fileSize}`,
        "Content-Length": String(cappedEnd - start + 1),
      },
    });
  }

  const stream = createReadStream(filePath);
  return new NextResponse(stream as unknown as ReadableStream, {
    headers: { ...baseHeaders, "Content-Length": String(fileSize) },
  });
}
