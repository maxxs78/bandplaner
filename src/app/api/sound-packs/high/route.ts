import { NextResponse } from "next/server";
import { createReadStream } from "fs";
import { Readable } from "stream";
import { requireUser } from "@/lib/access";
import { hasHighSoundPack, HIGH_SOUND_PACK_BYTES, HIGH_SOUND_PACK_FILE } from "@/lib/sound-pack";

/** Klangpaket "Hohe Qualitaet", sofern es die Server-Administration geladen hat. */
export async function GET() {
  await requireUser();
  if (!(await hasHighSoundPack())) return new NextResponse("Not found", { status: 404 });
  const stream = Readable.toWeb(createReadStream(HIGH_SOUND_PACK_FILE)) as ReadableStream<Uint8Array>;
  return new NextResponse(stream, {
    headers: {
      "Content-Type": "application/octet-stream",
      "Content-Length": String(HIGH_SOUND_PACK_BYTES),
      // Die Adresse enthaelt die Fassung, der Browser muss nicht erneut laden.
      "Cache-Control": "private, max-age=31536000, immutable",
    },
  });
}
