"use server";

import { prisma } from "@/lib/prisma";
import { requireMembership, canManageBandContent } from "@/lib/access";
import { deleteStoredFile } from "@/lib/uploads";
import { BAND_FILE_CATEGORIES } from "@/lib/band-file-categories";
import { revalidatePath } from "next/cache";
import type { BandFileCategory, BandFileVisibility } from "@/generated/prisma/client";

const CATEGORIES: readonly string[] = BAND_FILE_CATEGORIES;

export async function updateBandFileAction(
  bandId: string,
  fileId: string,
  data: { filename: string; category?: string; visibility: string }
) {
  const { user, membership, isFinanceAdmin } = await requireMembership(bandId);

  const filename = data.filename.trim();
  if (!filename) return;
  if (!CATEGORIES.includes(data.category as string)) return;
  if (data.visibility !== "INTERNAL" && data.visibility !== "PUBLIC") return;
  const visibility = data.visibility === "PUBLIC" && membership.band.publicFileLinksEnabled ? "PUBLIC" : "INTERNAL";

  const file = await prisma.bandFile.findUnique({ where: { id: fileId } });
  if (!file || file.bandId !== bandId) return;

  const isAdmin = canManageBandContent(membership.role, isFinanceAdmin);
  if (!isAdmin && file.uploadedById !== user.id) return;

  await prisma.bandFile.update({
    where: { id: fileId },
    data: { filename, category: data.category as BandFileCategory, visibility: visibility as BandFileVisibility },
  });
  revalidatePath(`/bands/${bandId}/files`);
}

export async function deleteBandFileAction(bandId: string, fileId: string) {
  const { user, membership, isFinanceAdmin } = await requireMembership(bandId);

  const file = await prisma.bandFile.findUnique({ where: { id: fileId } });
  if (!file || file.bandId !== bandId) return;

  const isAdmin = canManageBandContent(membership.role, isFinanceAdmin);
  if (!isAdmin && file.uploadedById !== user.id) return;

  await prisma.bandFile.delete({ where: { id: fileId } });
  await deleteStoredFile(file.storageKey);
  revalidatePath(`/bands/${bandId}/files`);
}

/**
 * Nachtraegliche Mehrfachverknuepfung: eine bereits hochgeladene Datei kann
 * zusaetzlich mit einem weiteren Termin/Ort/Equipment verknuepft werden (m:n,
 * siehe BandFile.events/locations/equipment in schema.prisma). Songs sind
 * hier bewusst ausgeklammert - die Song-Detailseite zeigt BandFile-Verknuepfungen
 * schon heute nicht an (separates SongFile-System dort).
 */
export async function linkBandFileToEventAction(bandId: string, eventId: string, formData: FormData) {
  const { can } = await requireMembership(bandId);
  if (!can("files", "CONTRIBUTE")) return;
  const fileId = formData.get("fileId") as string;
  if (!fileId) return;

  await prisma.bandFile.update({
    where: { id: fileId, bandId },
    data: { events: { connect: { id: eventId } } },
  });
  revalidatePath(`/bands/${bandId}/calendar/${eventId}`);
  revalidatePath(`/bands/${bandId}/files`);
}

export async function unlinkBandFileFromEventAction(bandId: string, fileId: string, eventId: string) {
  const { can } = await requireMembership(bandId);
  if (!can("files", "CONTRIBUTE")) return;

  await prisma.bandFile.update({
    where: { id: fileId, bandId },
    data: { events: { disconnect: { id: eventId } } },
  });
  revalidatePath(`/bands/${bandId}/calendar/${eventId}`);
  revalidatePath(`/bands/${bandId}/files`);
}

export async function linkBandFileToLocationAction(bandId: string, locationId: string, formData: FormData) {
  const { can } = await requireMembership(bandId);
  if (!can("files", "CONTRIBUTE")) return;
  const fileId = formData.get("fileId") as string;
  if (!fileId) return;

  await prisma.bandFile.update({
    where: { id: fileId, bandId },
    data: { locations: { connect: { id: locationId } } },
  });
  revalidatePath(`/bands/${bandId}/locations/${locationId}/edit`);
  revalidatePath(`/bands/${bandId}/files`);
}

export async function unlinkBandFileFromLocationAction(bandId: string, fileId: string, locationId: string) {
  const { can } = await requireMembership(bandId);
  if (!can("files", "CONTRIBUTE")) return;

  await prisma.bandFile.update({
    where: { id: fileId, bandId },
    data: { locations: { disconnect: { id: locationId } } },
  });
  revalidatePath(`/bands/${bandId}/locations/${locationId}/edit`);
  revalidatePath(`/bands/${bandId}/files`);
}

export async function linkBandFileToEquipmentAction(bandId: string, equipmentId: string, formData: FormData) {
  const { can } = await requireMembership(bandId);
  if (!can("files", "CONTRIBUTE")) return;
  const fileId = formData.get("fileId") as string;
  if (!fileId) return;

  await prisma.bandFile.update({
    where: { id: fileId, bandId },
    data: { equipment: { connect: { id: equipmentId } } },
  });
  revalidatePath(`/bands/${bandId}/equipment/${equipmentId}/edit`);
  revalidatePath(`/bands/${bandId}/files`);
}

export async function unlinkBandFileFromEquipmentAction(bandId: string, fileId: string, equipmentId: string) {
  const { can } = await requireMembership(bandId);
  if (!can("files", "CONTRIBUTE")) return;

  await prisma.bandFile.update({
    where: { id: fileId, bandId },
    data: { equipment: { disconnect: { id: equipmentId } } },
  });
  revalidatePath(`/bands/${bandId}/equipment/${equipmentId}/edit`);
  revalidatePath(`/bands/${bandId}/files`);
}
