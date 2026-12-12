import { notFound, redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { requireMembership, canManageBandContent } from "@/lib/access";
import { prisma } from "@/lib/prisma";
import { getEnabledFeatures } from "@/lib/features";
import { equipmentVisibleInBand } from "@/lib/equipment-visibility";
import { updateEquipmentAction, uploadEquipmentFileAction } from "../../actions";
import {
  deleteBandFileAction,
  updateBandFileAction,
  linkBandFileToEquipmentAction,
  unlinkBandFileFromEquipmentAction,
} from "../../../files/actions";
import { EquipmentForm } from "@/components/equipment-form";
import { MinimalFileUpload } from "@/components/band-file-upload";
import { FileList, type FileListItem } from "@/components/file-list";
import { Card } from "@/components/ui/card";

export default async function EditEquipmentPage({
  params,
}: {
  params: Promise<{ bandId: string; equipmentId: string }>;
}) {
  const { bandId, equipmentId } = await params;
  const { user, membership, isFinanceAdmin, can } = await requireMembership(bandId);
  if (!getEnabledFeatures(membership.band).equipment) redirect(`/bands/${bandId}`);
  const t = await getTranslations("equipment");
  const tFiles = await getTranslations("bandFiles.linkExisting");

  const [equipment, otherFiles] = await Promise.all([
    prisma.equipment.findFirst({
      where: { id: equipmentId, ...equipmentVisibleInBand(bandId) },
      include: {
        files: {
          orderBy: { createdAt: "desc" },
          include: {
            uploadedBy: { select: { name: true } },
            songs: { select: { id: true, title: true } },
            events: { select: { id: true, title: true } },
            locations: { select: { id: true, name: true } },
          },
        },
      },
    }),
    prisma.bandFile.findMany({
      where: { bandId, NOT: { equipment: { some: { id: equipmentId } } } },
      orderBy: { createdAt: "desc" },
      select: { id: true, filename: true },
    }),
  ]);
  if (!equipment) notFound();

  // Band-Equipment darf jede inhalte-berechtigte Person dieser Band bearbeiten;
  // persönliches Equipment ausschließlich die besitzende Person selbst.
  const canEdit = equipment.ownerUserId
    ? equipment.ownerUserId === user.id
    : can("equipment", "EDIT");
  if (!canEdit) {
    redirect(`/bands/${bandId}/equipment`);
  }
  const isAdmin = canManageBandContent(membership.role, isFinanceAdmin);

  const memberships = await prisma.membership.findMany({
    where: { bandId },
    include: { user: { select: { id: true, name: true } } },
    orderBy: { createdAt: "asc" },
  });
  const members = memberships.map((m) => m.user);

  const boundAction = updateEquipmentAction.bind(null, bandId, equipmentId);

  const files: FileListItem[] = equipment.files.map((f) => ({
    id: f.id,
    filename: f.filename,
    size: f.size,
    category: f.category,
    visibility: f.visibility,
    rawVisibility: f.visibility,
    kind: "band" as const,
    shareToken: f.shareToken,
    uploadedBy: f.uploadedBy,
    uploadedById: f.uploadedById,
    songs: f.songs,
    events: f.events,
    locations: f.locations,
    downloadHref: `/api/band-files/${f.id}`,
    deleteAction: deleteBandFileAction.bind(null, bandId, f.id),
    updateAction: updateBandFileAction.bind(null, bandId, f.id),
    unlinkAction: unlinkBandFileFromEquipmentAction.bind(null, bandId, f.id, equipmentId),
  }));

  return (
    <div className="mx-auto max-w-lg space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-foreground">{t("editTitle")}</h1>
        <Card className="mt-4">
          <EquipmentForm
            action={boundAction}
            members={members}
            submitLabel={t("editSubmit")}
            ownOnlyUserId={can("equipment", "EDIT") ? undefined : user.id}
            defaultValues={{
              name: equipment.name,
              description: equipment.description ?? "",
              location: equipment.location ?? "",
              ownerId: equipment.ownerUserId ?? "",
              responsibleId: equipment.responsibleId ?? "",
              category: equipment.category,
              icon: equipment.icon,
              color: equipment.color,
            }}
          />
        </Card>
      </div>

      <Card>
        <h2 className="font-semibold text-foreground">{t("files")}</h2>
        <p className="mt-1 text-xs text-muted">{t("filesDescription")}</p>
        <div className="mt-3">
          <MinimalFileUpload
            action={uploadEquipmentFileAction.bind(null, bandId, equipmentId)}
            publicLinksEnabled={membership.band.publicFileLinksEnabled}
          />
        </div>
        <div className="mt-3">
          <FileList
            files={files}
            currentUserId={user.id}
            isAdmin={isAdmin}
            publicLinksEnabled={membership.band.publicFileLinksEnabled}
          />
        </div>
        {otherFiles.length > 0 && (
          <form
            action={linkBandFileToEquipmentAction.bind(null, bandId, equipmentId)}
            className="mt-3 flex flex-wrap items-center gap-2 border-t border-border pt-3"
          >
            <select
              name="fileId"
              defaultValue=""
              required
              className="min-w-0 flex-1 rounded-lg border border-border bg-surface px-2 py-1.5 text-sm text-foreground"
            >
              <option value="" disabled>
                {tFiles("placeholder")}
              </option>
              {otherFiles.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.filename}
                </option>
              ))}
            </select>
            <button
              type="submit"
              className="rounded-lg border border-border px-3 py-1.5 text-sm font-medium text-foreground hover:border-primary"
            >
              {tFiles("button")}
            </button>
          </form>
        )}
      </Card>
    </div>
  );
}
