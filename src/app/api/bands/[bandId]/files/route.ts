import { NextResponse } from "next/server";
import { getTranslations } from "next-intl/server";
import { revalidatePath } from "next/cache";
import { requireMembership } from "@/lib/access";
import { BAND_FILE_CATEGORIES } from "@/lib/band-file-categories";
import { checkStorageQuota } from "@/lib/band-storage";
import { equipmentVisibleInBand } from "@/lib/equipment-visibility";
import { bandFileExtension, MAX_BAND_FILE_BYTES } from "@/lib/media";
import { notifyBand } from "@/lib/notifications";
import { prisma } from "@/lib/prisma";
import { quotaExceededResponse, receiveUpload } from "@/lib/upload-stream";

/**
 * Datei fuer den Dateibereich, auch von Termin-, Equipment- und Ortsseiten. Eigene
 * Adresse statt Server Action, weil diese auf 30 MB begrenzt sind. Der Dateiname
 * steht URL-kodiert in einer Kopfzeile, die Auswahl aus dem Formular in der Adresse.
 */
export async function POST(request: Request, { params }: { params: Promise<{ bandId: string }> }) {
  const { bandId } = await params;
  const { user, membership, can } = await requireMembership(bandId);
  const t = await getTranslations("bandFiles.actions");
  const reject = (error: string, status = 400) => NextResponse.json({ error }, { status });
  if (!can("files", "CONTRIBUTE")) return reject(t("noPermission"), 403);

  let filename = "";
  try {
    filename = decodeURIComponent(request.headers.get("x-filename") ?? "").trim().slice(-200);
  } catch {
    // Unlesbar kodiert: wird unten abgelehnt.
  }
  if (!filename) return reject(t("fileRequired"));
  const extension = bandFileExtension(filename);
  if (!extension) return reject(t("typeNotAllowed"));

  const announced = Number(request.headers.get("content-length")) || 0;
  if (announced > MAX_BAND_FILE_BYTES) return reject(t("tooLarge"), 413);
  const exceeded = await checkStorageQuota(bandId, announced);
  if (exceeded) return quotaExceededResponse(exceeded);

  const query = new URL(request.url).searchParams;
  const category = BAND_FILE_CATEGORIES.find((c) => c === query.get("category")) ?? "OTHER";
  const visibility =
    query.get("visibility") === "PUBLIC" && membership.band.publicFileLinksEnabled ? "PUBLIC" : "INTERNAL";

  const eventId = query.get("eventId");
  const songId = query.get("songId");
  const equipmentId = query.get("equipmentId");
  const locationId = query.get("locationId");
  const select = { id: true };
  if (eventId && !(await prisma.event.findUnique({ where: { id: eventId, bandId }, select }))) {
    return reject(t("invalidEvent"));
  }
  if (songId && !(await prisma.song.findUnique({ where: { id: songId, bandId }, select }))) {
    return reject(t("invalidSong"));
  }
  if (
    equipmentId &&
    !(await prisma.equipment.findFirst({ where: { id: equipmentId, ...equipmentVisibleInBand(bandId) }, select }))
  ) {
    return reject(t("invalidEquipment"));
  }
  if (locationId && !(await prisma.location.findUnique({ where: { id: locationId, bandId }, select }))) {
    return reject(t("invalidLocation"));
  }

  return receiveUpload(
    request,
    {
      subdir: "band-files",
      extension,
      maxBytes: MAX_BAND_FILE_BYTES,
      headBytes: 1,
      isValidStart: () => true,
      messages: { invalid: t("fileRequired"), tooLarge: t("tooLarge"), failed: t("uploadFailed") },
    },
    async (storageKey, size) => {
      const tooMuch = await checkStorageQuota(bandId, size);
      if (tooMuch) return quotaExceededResponse(tooMuch);
      await prisma.bandFile.create({
        data: {
          bandId,
          uploadedById: user.id,
          filename,
          storageKey,
          mimeType: request.headers.get("content-type")?.slice(0, 100) || "application/octet-stream",
          size,
          category,
          visibility,
          events: eventId ? { connect: { id: eventId } } : undefined,
          songs: songId ? { connect: { id: songId } } : undefined,
          equipment: equipmentId ? { connect: { id: equipmentId } } : undefined,
          locations: locationId ? { connect: { id: locationId } } : undefined,
        },
      });
      try {
        await notifyBand({
          bandId,
          event: "NEW_FILE",
          excludeUserId: user.id,
          namespace: "bandFiles.actions",
          buildMessage: (t) => ({
            subject: t("newFileSubject", { filename }),
            body: t("newFileBody", { name: user.name ?? "", filename }),
          }),
          path: `/bands/${bandId}/files`,
        });
      } catch (error) {
        // Die Datei ist gespeichert und eingetragen, sie darf jetzt nicht mehr verworfen werden.
        console.error("Benachrichtigung zur neuen Datei fehlgeschlagen:", error);
      }
      revalidatePath(`/bands/${bandId}/files`);
      if (eventId) revalidatePath(`/bands/${bandId}/calendar/${eventId}`);
      if (equipmentId) revalidatePath(`/bands/${bandId}/equipment/${equipmentId}/edit`);
      if (locationId) revalidatePath(`/bands/${bandId}/locations/${locationId}/edit`);
      return NextResponse.json({ ok: true });
    }
  );
}
