import Link from "next/link";
import { getTranslations, getFormatter } from "next-intl/server";
import { requireMembership } from "@/lib/access";
import { prisma } from "@/lib/prisma";
import { Card } from "@/components/ui/card";
import { AbsenceForm } from "@/components/absence-form";
import { AbsenceRow } from "@/components/absence-row";
import { DeleteButton } from "@/components/delete-button";
import { deleteAbsenceAction } from "./actions";
import clsx from "clsx";

const statusSymbol: Record<string, { icon: string; className: string }> = {
  YES: { icon: "✓", className: "bg-success/15 text-success" },
  NO: { icon: "✗", className: "bg-danger/15 text-danger" },
  MAYBE: { icon: "?", className: "bg-warning/15 text-warning" },
};

export default async function AvailabilityPage({
  params,
}: {
  params: Promise<{ bandId: string }>;
}) {
  const { bandId } = await params;
  const { user, membership } = await requireMembership(bandId);
  const t = await getTranslations("availabilityPage");
  const format = await getFormatter();

  const [members, events, absences] = await Promise.all([
    prisma.membership.findMany({ where: { bandId }, include: { user: true }, orderBy: { createdAt: "asc" } }),
    prisma.event.findMany({
      where: { bandId, startsAt: { gte: new Date() } },
      orderBy: { startsAt: "asc" },
      take: 8,
      include: { availabilities: true, participants: true },
    }),
    prisma.absence.findMany({
      where: { bandId, endDate: { gte: new Date() } },
      include: { user: true },
      orderBy: { startDate: "asc" },
    }),
  ]);

  return (
    <div className="space-y-8">
      <div>
        <h2 className="font-semibold text-foreground">{t("matrixTitle")}</h2>
        <p className="mt-1 text-sm text-muted">{t("matrixSubtitle")}</p>
        <Card className="mt-3 overflow-x-auto">
          {events.length === 0 ? (
            <p className="text-sm text-muted">{t("noUpcomingEvents")}</p>
          ) : (
            <table className="w-full min-w-[500px] border-collapse text-sm">
              <thead>
                <tr>
                  <th className="border-b border-border pb-2 pr-4 text-left font-medium text-muted">
                    {t("member")}
                  </th>
                  {events.map((e) => (
                    <th key={e.id} className="border-b border-border px-2 pb-2 text-center font-medium text-muted">
                      <Link href={`/bands/${bandId}/calendar/${e.id}`} className="hover:text-primary">
                        {format.dateTime(e.startsAt, { day: "2-digit", month: "2-digit" })}
                        <br />
                        <span className="text-xs">{e.title}</span>
                      </Link>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {members.map((m) => (
                  <tr key={m.id}>
                    <td className="border-b border-border py-2 pr-4 text-foreground">
                      {m.user.name}
                      {m.userId === user.id && <span className="text-muted">{t("you")}</span>}
                    </td>
                    {events.map((e) => {
                      const isParticipant = e.participants.some((p) => p.userId === m.userId);
                      const a = e.availabilities.find((av) => av.userId === m.userId);
                      return (
                        <td key={e.id} className="border-b border-border px-2 py-2 text-center">
                          {!isParticipant ? (
                            <span className="text-muted/40" title={t("notApplicableTitle")}>
                              {t("notApplicable")}
                            </span>
                          ) : a ? (
                            <span
                              className={clsx(
                                "inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold",
                                statusSymbol[a.status].className
                              )}
                            >
                              {statusSymbol[a.status].icon}
                            </span>
                          ) : (
                            <span className="text-muted">–</span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      </div>

      <div>
        <h2 className="font-semibold text-foreground">{t("personalAbsences")}</h2>
        <p className="mt-1 text-sm text-muted">{t("personalAbsencesSubtitle")}</p>
        <Card className="mt-3">
          <AbsenceForm bandId={bandId} />
        </Card>

        <div className="mt-3 space-y-2">
          {absences.length === 0 && (
            <p className="text-sm text-muted">{t("noAbsences")}</p>
          )}
          {absences.map((a) => {
            const isOwn = a.userId === user.id;
            return (
              <AbsenceRow
                key={a.id}
                bandId={bandId}
                name={a.user.name}
                summary={`${format.dateTime(a.startDate, { dateStyle: "medium" })} – ${format.dateTime(a.endDate, {
                  dateStyle: "medium",
                })}${a.reason ? ` · ${a.reason}` : ""}`}
                absence={{
                  id: a.id,
                  startDate: a.startDate.toISOString().slice(0, 10),
                  endDate: a.endDate.toISOString().slice(0, 10),
                  reason: a.reason ?? "",
                }}
                canEdit={isOwn}
                deleteButton={
                  isOwn || membership.role === "ADMIN" ? (
                    <DeleteButton
                      action={deleteAbsenceAction.bind(null, bandId, a.id)}
                      label={t("remove")}
                      confirmMessage={t("removeConfirm")}
                    />
                  ) : undefined
                }
              />
            );
          })}
        </div>
      </div>
    </div>
  );
}
