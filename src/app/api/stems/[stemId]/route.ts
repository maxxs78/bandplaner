import { NextResponse } from "next/server";
import { checkStorageQuota } from "@/lib/band-storage";
import { prisma } from "@/lib/prisma";
import { authorizeStem } from "@/lib/stem-access";
import { streamStem } from "@/lib/stem-response";
import { receiveMp3 } from "@/lib/stem-upload";
import { quotaExceededResponse } from "@/lib/upload-stream";
import { stemStorageUsage } from "@/lib/stems";
import { deleteStoredFile } from "@/lib/uploads";

type Context = { params: Promise<{ stemId: string }> };

const wantsMono = (request: Request) => new URL(request.url).searchParams.get("variant") === "mono";

/** Spur zum Anhoeren im Uebungsmodus. */
export async function GET(request: Request, { params }: Context) {
  const access = await authorizeStem((await params).stemId, "listen");
  if (access instanceof NextResponse) return access;
  return streamStem(wantsMono(request) ? access.stem.monoKey : access.stem.stereoKey, "inline");
}

/** Nimmt eine Datei einer angefangenen Spur entgegen (siehe beginStemUploadAction). */
export async function PUT(request: Request, { params }: Context) {
  const { stemId } = await params;
  const access = await authorizeStem(stemId, "upload");
  if (access instanceof NextResponse) return access;
  const { stem, bandId } = access;

  return receiveMp3(request, "stems", async (storageKey, size) => {
    const replaced = await stemStorageUsage({ stemSet: { songId: stem.stemSet.songFile.songId } });
    const exceeded = await checkStorageQuota(bandId, size - replaced);
    if (exceeded) return quotaExceededResponse(exceeded);

    const mono = wantsMono(request);
    // Schlaegt fehl, wenn der Satz inzwischen verworfen wurde.
    await prisma.stem.update({
      where: { id: stemId, stemSet: { songId: null } },
      data: mono ? { monoKey: storageKey, monoSize: size } : { stereoKey: storageKey, stereoSize: size },
    });
    await deleteStoredFile(mono ? stem.monoKey : stem.stereoKey);
    return new NextResponse(null, { status: 204 });
  });
}
