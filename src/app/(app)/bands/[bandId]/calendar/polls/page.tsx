import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, Plus } from "lucide-react";
import { getTranslations, getFormatter } from "next-intl/server";
import { requireMembership, canManageContent, isGuestAccessExpired } from "@/lib/access";
import { prisma } from "@/lib/prisma";
import { getEnabledFeatures } from "@/lib/features";
import { Card, Badge } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { getEventTypeLabels, eventTypeBadgeVariant } from "@/lib/event-colors";
import { countCompleteVoters, hasAnsweredAll } from "@/lib/date-polls";

export default async function DatePollsPage({ params }: { params: Promise<{ bandId: string }> }) {
  const { bandId } = await params;
  const { user, membership } = await requireMembership(bandId);
  if (!getEnabledFeatures(membership.band).datePolls) redirect(`/bands/${bandId}/calendar`);

  const t = await getTranslations("datePolls");
  const eventTypeLabels = getEventTypeLabels(await getTranslations("calendar.eventTypes"));
  const format = await getFormatter();

  const [polls, memberships] = await Promise.all([
    prisma.datePoll.findMany({
      where: { bandId },
      orderBy: { createdAt: "desc" },
      include: {
        createdBy: { select: { name: true } },
        event: { select: { id: true, startsAt: true } },
        options: { orderBy: { order: "asc" }, include: { votes: { select: { userId: true } } } },
      },
    }),
    prisma.membership.findMany({ where: { bandId }, select: { userId: true, role: true, guestUntil: true } }),
  ]);
  const voterIds = memberships.filter((m) => !isGuestAccessExpired(m)).map((m) => m.userId);

  const open = polls.filter((p) => p.status === "OPEN");
  const closed = polls.filter((p) => p.status === "CLOSED");
  const canCreate = canManageContent(membership.role);

  function PollRow({ poll }: { poll: (typeof polls)[number] }) {
    const awaitingMe = poll.status === "OPEN" && !hasAnsweredAll(poll.options, user.id);
    const first = poll.options[0];
    return (
      <Link href={`/bands/${bandId}/calendar/polls/${poll.id}`}>
        <Card className="transition hover:border-primary/50">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <h3 className="font-semibold text-foreground">{poll.title}</h3>
              <p className="mt-0.5 text-sm text-muted">
                {t("optionsCount", { count: poll.options.length })}
                {first && poll.options.length > 0 && (
                  <>
                    {" · "}
                    {format.dateTime(first.startsAt, { dateStyle: "medium" })}
                    {poll.options.length > 1 &&
                      ` – ${format.dateTime(poll.options[poll.options.length - 1].startsAt, { dateStyle: "medium" })}`}
                  </>
                )}
              </p>
              {poll.status === "OPEN" ? (
                <p className="mt-1 text-xs text-muted">
                  {t("answeredOf", {
                    answered: countCompleteVoters(poll.options, voterIds),
                    total: voterIds.length,
                  })}
                </p>
              ) : (
                <p className="mt-1 text-xs text-muted">
                  {poll.event
                    ? `${t("statusEvent")}: ${format.dateTime(poll.event.startsAt, { dateStyle: "medium", timeStyle: "short" })}`
                    : t("statusNoEvent")}
                </p>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge variant={eventTypeBadgeVariant[poll.type]}>{eventTypeLabels[poll.type]}</Badge>
              {awaitingMe && <Badge variant="warning">{t("awaitingYou")}</Badge>}
            </div>
          </div>
        </Card>
      </Link>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <Link
          href={`/bands/${bandId}/calendar`}
          className="inline-flex items-center gap-1 text-sm text-muted hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" />
          {t("backToCalendar")}
        </Link>
        <div className="mt-2 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-xl font-semibold text-foreground">{t("pageTitle")}</h1>
            <p className="mt-1 max-w-xl text-sm text-muted">{t("intro")}</p>
          </div>
          {canCreate && (
            <Link href={`/bands/${bandId}/calendar/polls/new`}>
              <Button size="sm">
                <Plus className="h-4 w-4" />
                {t("newPoll")}
              </Button>
            </Link>
          )}
        </div>
      </div>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">{t("sectionOpen")}</h2>
        {open.length === 0 ? (
          <p className="text-sm text-muted">{t("emptyOpen")}</p>
        ) : (
          open.map((poll) => <PollRow key={poll.id} poll={poll} />)
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">{t("sectionClosed")}</h2>
        {closed.length === 0 ? (
          <p className="text-sm text-muted">{t("emptyClosed")}</p>
        ) : (
          closed.map((poll) => <PollRow key={poll.id} poll={poll} />)
        )}
      </section>
    </div>
  );
}
