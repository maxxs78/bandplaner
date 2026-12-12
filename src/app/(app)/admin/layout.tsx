import { getTranslations } from "next-intl/server";
import { requireServerAdmin } from "@/lib/access";
import { AdminTabs } from "@/components/admin/admin-tabs";
import { getUpdateStatus } from "@/lib/update-check";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireServerAdmin();
  const t = await getTranslations("admin");
  const updateStatus = await getUpdateStatus(true);
  const updateAvailable = (updateStatus.result?.newer.length ?? 0) > 0;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-foreground">{t("title")}</h1>
        <p className="mt-1 text-sm text-muted">{t("intro")}</p>
      </div>
      <AdminTabs updateAvailable={updateAvailable} />
      {children}
    </div>
  );
}
