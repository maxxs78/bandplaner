import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { requireMembership, canManageContent } from "@/lib/access";
import { prisma } from "@/lib/prisma";
import { getEnabledFeatures } from "@/lib/features";
import { Card } from "@/components/ui/card";
import { DatePollForm } from "@/components/date-poll-form";
import { createDatePollAction } from "../actions";

export default async function NewDatePollPage({ params }: { params: Promise<{ bandId: string }> }) {
  const { bandId } = await params;
  const { membership } = await requireMembership(bandId);
  const features = getEnabledFeatures(membership.band);
  if (!features.datePolls || !canManageContent(membership.role)) {
    redirect(`/bands/${bandId}/calendar`);
  }

  const t = await getTranslations("datePolls");
  const locations = features.locations
    ? await prisma.location.findMany({
        where: { bandId },
        orderBy: { name: "asc" },
        select: { id: true, name: true, address: true },
      })
    : undefined;

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <Link
        href={`/bands/${bandId}/calendar/polls`}
        className="inline-flex items-center gap-1 text-sm text-muted hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4" />
        {t("backToPolls")}
      </Link>
      <h1 className="text-xl font-semibold text-foreground">{t("newTitle")}</h1>
      <Card>
        <DatePollForm action={createDatePollAction.bind(null, bandId)} locations={locations} />
      </Card>
    </div>
  );
}
