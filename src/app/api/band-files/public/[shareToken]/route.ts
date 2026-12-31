import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { storedFileResponse } from "@/lib/file-response";

/** Öffentlicher, nicht authentifizierter Download - nur für Dateien mit visibility=PUBLIC. */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ shareToken: string }> }
) {
  const { shareToken } = await params;

  const bandFile = await prisma.bandFile.findUnique({
    where: { shareToken },
    include: { band: { select: { publicFileLinksEnabled: true } } },
  });
  if (!bandFile || bandFile.visibility !== "PUBLIC" || !bandFile.band.publicFileLinksEnabled) {
    return new NextResponse("Not found", { status: 404 });
  }

  return storedFileResponse(request, bandFile, "public, max-age=3600");
}
