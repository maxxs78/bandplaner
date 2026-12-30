import { createReadStream } from "fs";
import { stat } from "fs/promises";
import { NextResponse } from "next/server";
import { resolveStoredFilePath } from "@/lib/uploads";

/** Liefert die MP3-Datei einer Spur gestreamt aus. */
export async function streamStem(storageKey: string | null, disposition: "inline" | "attachment") {
  const filePath = storageKey && resolveStoredFilePath(storageKey);
  const size = filePath ? await stat(filePath).then((s) => s.size, () => null) : null;
  if (!filePath || size === null) return new NextResponse("Not found", { status: 404 });
  return new NextResponse(createReadStream(filePath) as unknown as ReadableStream, {
    headers: {
      "Content-Type": "audio/mpeg",
      "Content-Length": String(size),
      "Content-Disposition": disposition,
      "X-Content-Type-Options": "nosniff",
      // Eine Spur aendert sich nie, beim naechsten Oeffnen muss sie nicht neu geladen werden.
      "Cache-Control": disposition === "inline" ? "private, max-age=3600" : "private, no-store",
    },
  });
}
