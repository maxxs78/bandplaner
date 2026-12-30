import type { NextResponse } from "next/server";
import { getTranslations } from "next-intl/server";
import { receiveUpload } from "@/lib/upload-stream";

/** Reicht bei 192 kbit/s fuer rund 60 Minuten. */
const MAX_MP3_BYTES = 90 * 1024 * 1024;

function isMp3Start(head: Buffer) {
  return head.toString("latin1", 0, 3) === "ID3" || (head[0] === 0xff && (head[1] & 0xe0) === 0xe0);
}

/** Speichert den Request-Body als MP3-Datei, siehe receiveUpload. */
export async function receiveMp3(
  request: Request,
  subdir: "stems" | "song-files",
  store: (storageKey: string, size: number) => Promise<NextResponse>
) {
  const t = await getTranslations("stems.errors");
  return receiveUpload(
    request,
    {
      subdir,
      extension: "mp3",
      maxBytes: MAX_MP3_BYTES,
      headBytes: 3,
      isValidStart: isMp3Start,
      messages: { invalid: t("invalid"), tooLarge: t("tooLarge"), failed: t("uploadFailed") },
    },
    store
  );
}
