import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { isGuestAccessExpired } from "@/lib/access";
import { storedFileResponse } from "@/lib/file-response";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ fileId: string }> }
) {
  const { fileId } = await params;
  const session = await auth();
  if (!session?.user) {
    return new NextResponse("Unauthorized", { status: 401 });
  }

  const bandFile = await prisma.bandFile.findUnique({ where: { id: fileId } });
  if (!bandFile) {
    return new NextResponse("Not found", { status: 404 });
  }

  const membership = await prisma.membership.findUnique({
    where: { userId_bandId: { userId: session.user.id, bandId: bandFile.bandId } },
  });
  if (!membership || isGuestAccessExpired(membership)) {
    return new NextResponse("Forbidden", { status: 403 });
  }

  return storedFileResponse(request, bandFile, "private, no-store");
}
