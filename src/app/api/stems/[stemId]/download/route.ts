import { NextResponse } from "next/server";
import { authorizeStem } from "@/lib/stem-access";
import { streamStem } from "@/lib/stem-response";

/** Gespeicherte Spur zum Herunterladen: nur mit dem Recht "Spuren herunterladen". */
export async function GET(_request: Request, { params }: { params: Promise<{ stemId: string }> }) {
  const access = await authorizeStem((await params).stemId, "download");
  if (access instanceof NextResponse) return access;
  return streamStem(access.stem.stereoKey, "attachment");
}
