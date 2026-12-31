"use server";

import { getTranslations, getLocale } from "next-intl/server";
import { prisma } from "@/lib/prisma";
import { requireMembership, canManageBand } from "@/lib/access";
import { computeBandBalance } from "@/lib/finance-balance";
import {
  AREA_LEVELS,
  DEFAULT_GUEST_PERMISSIONS,
  DEFAULT_MEMBER_PERMISSIONS,
  PERMISSION_AREAS,
  PERMISSION_FLAGS,
  serializeMemberPermissions,
  type MemberPermissions,
  type PermissionLevel,
} from "@/lib/band-permissions";
import { getServerStemModels } from "@/lib/stem-model-access";
import { licensesConfirmed, STEM_MODEL_FIELDS, stemModelFlagsFrom } from "@/lib/stem-models";
import { toStemRole } from "@/lib/stem-roles";
import { revalidatePath } from "next/cache";

export type FormState = { error?: string } | undefined;

export async function updateBandFeaturesAction(
  bandId: string,
  _prevState: FormState,
  formData: FormData
): Promise<FormState> {
  const { membership } = await requireMembership(bandId);
  const t = await getTranslations("bandSettings.actions");
  if (!canManageBand(membership.role)) {
    return { error: t("onlyAdminsManageFeatures") };
  }

  const equipmentEnabled = formData.get("equipmentEnabled") === "on";
  const packlistsEnabled = formData.get("packlistsEnabled") === "on";
  const financeEnabled = formData.get("financeEnabled") === "on";
  const communicationEnabled = formData.get("communicationEnabled") === "on";
  const mediaPlayerEnabled = formData.get("mediaPlayerEnabled") === "on";
  const keyDetectionEnabled = formData.get("keyDetectionEnabled") === "on";
  const stemsEnabled = formData.get("stemsEnabled") === "on";
  const locationsEnabled = formData.get("locationsEnabled") === "on";
  const rehearsalTrackingEnabled = formData.get("rehearsalTrackingEnabled") === "on";
  const metronomeEnabled = formData.get("metronomeEnabled") === "on";
  const chatEnabled = formData.get("chatEnabled") === "on";
  const datePollsEnabled = formData.get("datePollsEnabled") === "on";
  const wasFinanceEnabled = membership.band.financeEnabled;
  const settlementModeRaw = formData.get("financeSettlementMode");
  const financeSettlementMode = settlementModeRaw === "BAND_BALANCE" ? "BAND_BALANCE" : "NO_BALANCE";

  if (membership.band.financeSettlementMode === "BAND_BALANCE" && financeSettlementMode === "NO_BALANCE") {
    const balance = await computeBandBalance(bandId);
    if (balance !== 0) {
      const locale = await getLocale();
      const formatted = (balance / 100).toLocaleString(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      return { error: t("balanceMustBeSettled", { balance: formatted }) };
    }
  }

  // Nicht angezeigte oder vom Server gesperrte Schalter behalten ihren Wert.
  const submittedModels = stemModelFlagsFrom(formData);
  const stemModels = Object.fromEntries(
    mediaPlayerEnabled && stemsEnabled
      ? (await getServerStemModels()).map((id) => [STEM_MODEL_FIELDS[id], submittedModels[STEM_MODEL_FIELDS[id]]])
      : []
  );
  if (!licensesConfirmed(membership.band, stemModels, formData)) {
    return { error: (await getTranslations("stems.modelSwitches"))("confirmMissing") };
  }

  await prisma.band.update({
    where: { id: bandId },
    data: {
      ...stemModels,
      equipmentEnabled,
      packlistsEnabled,
      financeEnabled,
      financeSettlementMode,
      communicationEnabled,
      mediaPlayerEnabled,
      keyDetectionEnabled,
      stemsEnabled,
      locationsEnabled,
      rehearsalTrackingEnabled,
      metronomeEnabled,
      chatEnabled,
      datePollsEnabled,
    },
  });

  if (financeEnabled && !wasFinanceEnabled) {
    const hasFinanceAdmin = await prisma.bandFinanceAdmin.findFirst({ where: { bandId } });
    if (!hasFinanceAdmin) {
      await prisma.bandFinanceAdmin.create({ data: { bandId, userId: membership.userId } });
    }
  }

  revalidatePath(`/bands/${bandId}`, "layout");
  return undefined;
}

export async function updateFinanceAdminsAction(
  bandId: string,
  _prevState: FormState,
  formData: FormData
): Promise<FormState> {
  const { membership } = await requireMembership(bandId);
  const t = await getTranslations("bandSettings.actions");
  if (!canManageBand(membership.role)) {
    return { error: t("onlyAdminsManageFinanceAdmins") };
  }

  const newUserIds = formData.getAll("financeAdminIds").map(String);

  if (membership.band.financeEnabled && newUserIds.length === 0) {
    return { error: t("needsAtLeastOneFinanceAdmin") };
  }

  if (newUserIds.length > 0) {
    const validMembers = await prisma.membership.findMany({
      where: { bandId, userId: { in: newUserIds } },
      select: { userId: true },
    });
    if (validMembers.length !== newUserIds.length) {
      return { error: t("invalidSelection") };
    }
  }

  await prisma.$transaction([
    prisma.bandFinanceAdmin.deleteMany({ where: { bandId, userId: { notIn: newUserIds } } }),
    ...newUserIds.map((userId) =>
      prisma.bandFinanceAdmin.upsert({
        where: { bandId_userId: { bandId, userId } },
        create: { bandId, userId },
        update: {},
      })
    ),
  ]);

  revalidatePath(`/bands/${bandId}`, "layout");
  return undefined;
}

export async function updateBandSettingsAction(
  bandId: string,
  _prevState: FormState,
  formData: FormData
): Promise<FormState> {
  const { membership } = await requireMembership(bandId);
  const t = await getTranslations("bandSettings.actions");
  if (!canManageBand(membership.role)) {
    return { error: t("onlyAdminsManageSettings") };
  }

  const daysRaw = (formData.get("defaultGuestAccessDays") as string)?.trim();
  let defaultGuestAccessDays: number | null = null;
  if (daysRaw) {
    const parsed = Number(daysRaw);
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > 3650) {
      return { error: t("invalidGuestAccessDays") };
    }
    defaultGuestAccessDays = parsed;
  }

  const publicFileLinksEnabled = formData.get("publicFileLinksEnabled") === "on";

  await prisma.band.update({
    where: { id: bandId },
    data: { defaultGuestAccessDays, publicFileLinksEnabled },
  });

  revalidatePath(`/bands/${bandId}`, "layout");
  return undefined;
}

/**
 * Liest eine Matrix-Spalte aus dem Formular (Felder mit Praefix, z. B.
 * "guest_events"). Gibt null bei ungueltigen Werten zurueck.
 */
function readPermissionColumn(
  formData: FormData,
  prefix: string,
  defaults: MemberPermissions,
  withFinance: boolean
): MemberPermissions | null {
  const permissions: MemberPermissions = { ...defaults };
  for (const area of PERMISSION_AREAS) {
    const value = formData.get(prefix + area);
    if (typeof value !== "string" || !(AREA_LEVELS[area] as readonly string[]).includes(value)) return null;
    permissions[area] = value as PermissionLevel;
  }
  if (withFinance) {
    const finance = formData.get(prefix + "finance");
    if (finance !== "OWN" && finance !== "ALL") return null;
    permissions.finance = finance;
  }
  for (const flag of PERMISSION_FLAGS) {
    const value = formData.get(prefix + flag);
    if (value !== "true" && value !== "false") return null;
    permissions[flag] = value === "true";
  }
  return permissions;
}

/**
 * Speichert die Rechte-Matrix fuer Mitglieder und Gaeste (siehe
 * src/lib/band-permissions.ts). Nur Admins. Gespeichert werden nur Abweichungen
 * vom jeweiligen Standard. Gibt bei Erfolg {} zurueck (Formular zeigt "Gespeichert").
 * Finanzen sind fuer Gaeste nie Teil der Matrix.
 */
export async function updateMemberPermissionsAction(
  bandId: string,
  _prevState: FormState,
  formData: FormData
): Promise<FormState> {
  const { membership } = await requireMembership(bandId);
  const t = await getTranslations("bandSettings.actions");
  if (!canManageBand(membership.role)) {
    return { error: t("onlyAdminsManageSettings") };
  }

  const members = readPermissionColumn(formData, "member_", DEFAULT_MEMBER_PERMISSIONS, true);
  const guests = readPermissionColumn(formData, "guest_", DEFAULT_GUEST_PERMISSIONS, false);
  if (!members || !guests) {
    return { error: t("invalidPermissions") };
  }

  await prisma.band.update({
    where: { id: bandId },
    data: {
      memberPermissions: serializeMemberPermissions(members),
      guestPermissions: serializeMemberPermissions(guests, DEFAULT_GUEST_PERMISSIONS),
    },
  });

  revalidatePath(`/bands/${bandId}`, "layout");
  return {};
}

/**
 * Ersetzt den kompletten Besetzungsrollen-Katalog der Band durch die im
 * Formular uebermittelte, geordnete Liste. Wirkt nur als Kopiervorlage fuer
 * neue Gigs (siehe EventLineupEntry) - bestehende Gigs bleiben unberuehrt.
 */
export async function updateLineupRolesAction(
  bandId: string,
  _prevState: FormState,
  formData: FormData
): Promise<FormState> {
  const { membership } = await requireMembership(bandId);
  const t = await getTranslations("bandSettings.actions");
  if (!canManageBand(membership.role)) {
    return { error: t("onlyAdminsManageSettings") };
  }

  const names = formData.getAll("roleName").map((v) => String(v).trim());
  const defaultAssigneeIds = formData.getAll("defaultAssigneeId").map(String);
  const stemRoles = formData.getAll("stemRole");
  const roles = names
    .map((name, i) => ({
      name,
      defaultAssigneeId: defaultAssigneeIds[i] || null,
      stemRole: toStemRole(stemRoles[i]),
    }))
    .filter((role) => role.name.length > 0);

  await prisma.$transaction([
    prisma.bandLineupRole.deleteMany({ where: { bandId } }),
    prisma.bandLineupRole.createMany({
      data: roles.map((role, order) => ({ bandId, order, ...role })),
    }),
  ]);

  revalidatePath(`/bands/${bandId}/settings`);
  return undefined;
}
