import { getTranslations, getFormatter } from "next-intl/server";
import { requireServerAdmin } from "@/lib/access";
import { prisma } from "@/lib/prisma";
import { getServerSettings } from "@/lib/server-settings";
import { ServerAdminForm } from "@/components/admin/server-admin-form";
import { saveServerAdminSettingsAction } from "./actions";

export default async function AdminPage() {
  const sessionUser = await requireServerAdmin();
  const t = await getTranslations("admin");
  const format = await getFormatter();

  const [settings, users] = await Promise.all([
    getServerSettings(),
    prisma.user.findMany({
      orderBy: { createdAt: "asc" },
      select: {
        id: true,
        name: true,
        email: true,
        createdAt: true,
        isServerAdmin: true,
        canCreateBands: true,
        _count: { select: { memberships: true } },
      },
    }),
  ]);

  return (
    <ServerAdminForm
      action={saveServerAdminSettingsAction}
      initialPolicy={settings.bandCreationPolicy}
      initialApp={{ pwaEnabled: settings.pwaEnabled, pushEnabled: settings.pushEnabled }}
      users={users.map((u) => ({
        id: u.id,
        name: u.name,
        email: u.email,
        isSelf: u.id === sessionUser.id,
        isServerAdmin: u.isServerAdmin,
        canCreateBands: u.canCreateBands,
        meta: t("users.meta", {
          bands: u._count.memberships,
          date: format.dateTime(u.createdAt, { dateStyle: "medium" }),
        }),
      }))}
    />
  );
}
