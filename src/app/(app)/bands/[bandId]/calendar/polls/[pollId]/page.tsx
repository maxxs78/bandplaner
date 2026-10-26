import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, CalendarCheck, CalendarOff, Check, HelpCircle, Lock, RotateCcw, X } from "lucide-react";
import { getTranslations, getFormatter } from "next-intl/server";
import { requireMembership, isGuestAccessExpired } from "@/lib/access";
import { canManagePoll } from "@/lib/date-poll-access";
import { prisma } from "@/lib/prisma";
import { getEnabledFeatures } from "@/lib/features";
import { Card, Badge } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { AvailabilityButtons } from "@/components/availability-buttons";
import { ConfirmActionButton } from "@/components/confirm-action-button";
import { DeleteButton } from "@/components/delete-button";
import { getEventTypeLabels, eventTypeBadgeVariant } from "@/lib/event-colors";
import { absenceOverlapsOption, bestOptionIds, tallyVotes } from "@/lib/date-polls";
import {
  voteDatePollAction,
  finalizeDatePollAction,
  closeDatePollAction,
  reopenDatePollAction,
  deleteDatePollAction,
} from "../actions";

const answerIcon = {
  YES: { Icon: Check, className: "bg-success/15 text-success" },
  MAYBE: { Icon: HelpCircle, className: "bg-warning/15 text-warning" },
  NO: { Icon: X, className: "bg-danger/15 text-danger" },
} as const;

export default async function DatePollDetailPage({
  params,
}: {
  params: Promise<{ bandId: string; pollId: string }>;
}) {
  const { bandId, pollId } = await params;
  const { user, membership, isFinanceAdmin } = await requireMembership(bandId);
  if (!getEnabledFeatures(membership.band).datePolls) redirect(`/bands/${bandId}/calendar`);

  const poll = await prisma.datePoll.findUnique({
    where: { id: pollId, bandId },
    include: {
      createdBy: { select: { name: true } },
      place: { select: { name: true, address: true } },
      options: { orderBy: { order: "asc" }, include: { votes: { select: { userId: true, status: true } } } },
    },
  });
  if (!poll) notFound();

  const t = await getTranslations("datePolls");
  const tDetail = await getTranslations("datePolls.detail");
  const tAnswer = await getTranslations("availabilityButtons");
  const eventTypeLabels = getEventTypeLabels(await getTranslations("calendar.eventTypes"));
  const format = await getFormatter();

  const memberships = await prisma.membership.findMany({
    where: { bandId },
    orderBy: { createdAt: "asc" },
    include: { user: { select: { id: true, name: true } } },
  });
  const voters = memberships.filter((m) => !isGuestAccessExpired(m)).map((m) => m.user);
  const voterIds = voters.map((v) => v.id);

  const firstStart = poll.options[0]?.startsAt;
  const lastEnd = poll.options.reduce<Date | null>(
    (latest, o) => (!latest || o.endsAt > latest ? o.endsAt : latest),
    null
  );
  const absences =
    firstStart && lastEnd
      ? await prisma.absence.findMany({
          where: { bandId, userId: { in: voterIds }, startDate: { lte: lastEnd }, endDate: { gte: new Date(firstStart.getTime() - 24 * 3600 * 1000) } },
          select: { userId: true, startDate: true, endDate: true },
        })
      : [];

  const isOpen = poll.status === "OPEN";
  const canManage = canManagePoll(membership.role, isFinanceAdmin, user.id, poll);
  const tallies = poll.options.map((o) => ({ id: o.id, tally: tallyVotes(o.votes) }));
  const best = isOpen ? bestOptionIds(tallies) : new Set<string>();
  const myVotes = new Map(
    poll.options.map((o) => [o.id, o.votes.find((v) => v.userId === user.id)?.status] as const)
  );

  const formatDay = (date: Date) =>
    format.dateTime(date, { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  const formatTimes = (start: Date, end: Date) =>
    `${format.dateTime(start, { hour: "2-digit", minute: "2-digit" })} – ${format.dateTime(end, { hour: "2-digit", minute: "2-digit" })}`;
  const placeLabel = poll.place ? [poll.place.name, poll.place.address].filter(Boolean).join(" · ") : poll.location;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <Link
          href={`/bands/${bandId}/calendar/polls`}
          className="inline-flex items-center gap-1 text-sm text-muted hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" />
          {t("backToPolls")}
        </Link>
        <div className="mt-2 flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-xl font-semibold text-foreground">{poll.title}</h1>
            {poll.createdBy && <p className="mt-0.5 text-sm text-muted">{t("createdBy", { name: poll.createdBy.name })}</p>}
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge variant={eventTypeBadgeVariant[poll.type]}>{eventTypeLabels[poll.type]}</Badge>
            <Badge variant={isOpen ? "success" : "default"}>{isOpen ? t("statusOpen") : t("statusClosed")}</Badge>
          </div>
        </div>
        {placeLabel && <p className="mt-2 text-sm text-foreground">{placeLabel}</p>}
        {poll.description && <p className="mt-2 whitespace-pre-line text-sm text-muted">{poll.description}</p>}
      </div>

      {!isOpen && (
        <Card className="flex flex-wrap items-center justify-between gap-3 bg-surface-muted">
          <p className="flex items-center gap-2 text-sm text-muted">
            <Lock className="h-4 w-4" />
            {tDetail("closedHint")}
          </p>
          {poll.eventId && (
            <Link href={`/bands/${bandId}/calendar/${poll.eventId}`}>
              <Button size="sm">
                <CalendarCheck className="h-4 w-4" />
                {tDetail("goToEvent")}
              </Button>
            </Link>
          )}
        </Card>
      )}

      {isOpen && (
        <Card>
          <h2 className="font-semibold text-foreground">{tDetail("yourAnswers")}</h2>
          <p className="mt-1 text-sm text-muted">{tDetail("yourAnswersHint")}</p>
          <ul className="mt-4 divide-y divide-border">
            {poll.options.map((option) => (
              <li key={option.id} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                <div>
                  <p className="text-sm font-medium text-foreground">{formatDay(option.startsAt)}</p>
                  <p className="text-sm text-muted">{formatTimes(option.startsAt, option.endsAt)}</p>
                </div>
                <AvailabilityButtons
                  action={voteDatePollAction.bind(null, bandId, pollId, option.id)}
                  current={myVotes.get(option.id)}
                />
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card>
        <h2 className="font-semibold text-foreground">{tDetail("results")}</h2>
        <p className="mt-1 text-xs text-muted">{tDetail("legend")}</p>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-max border-collapse text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs text-muted">
                <th className="py-2 pr-4 font-medium">{tDetail("option")}</th>
                {voters.map((voter) => (
                  <th key={voter.id} className="px-2 py-2 text-center font-medium">
                    {voter.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {poll.options.map((option) => {
                const tally = tallyVotes(option.votes);
                const isBest = best.has(option.id);
                return (
                  <tr key={option.id} className={isBest ? "bg-success/5" : undefined}>
                    <td className="border-b border-border py-3 pr-4 align-top">
                      <p className="font-medium text-foreground">{formatDay(option.startsAt)}</p>
                      <p className="text-muted">{formatTimes(option.startsAt, option.endsAt)}</p>
                      <p className="mt-1 text-xs text-muted">
                        {tDetail("totals", { yes: tally.yes, maybe: tally.maybe, no: tally.no })}
                      </p>
                      {isBest && (
                        <Badge variant="success" className="mt-1">
                          {tDetail("best")}
                        </Badge>
                      )}
                      {isOpen && canManage && (
                        <div className="mt-2">
                          <ConfirmActionButton
                            action={finalizeDatePollAction.bind(null, bandId, pollId, option.id)}
                            label={tDetail("setDate")}
                            confirmMessage={tDetail("setDateConfirm")}
                            variant={isBest ? "primary" : "secondary"}
                            icon={<CalendarCheck className="h-4 w-4" />}
                          />
                        </div>
                      )}
                    </td>
                    {voters.map((voter) => {
                      const vote = option.votes.find((v) => v.userId === voter.id);
                      const absent = absences.some((a) => a.userId === voter.id && absenceOverlapsOption(a, option));
                      const icon = vote ? answerIcon[vote.status] : null;
                      return (
                        <td key={voter.id} className="border-b border-border px-2 py-3 text-center align-top">
                          <span className="inline-flex items-center justify-center gap-1">
                            {icon ? (
                              <span className={`inline-flex h-7 w-7 items-center justify-center rounded-full ${icon.className}`}>
                                <icon.Icon className="h-4 w-4" aria-hidden />
                                <span className="sr-only">{vote ? tAnswer(vote.status) : ""}</span>
                              </span>
                            ) : (
                              <span className="text-muted" title={tDetail("noAnswer")}>
                                –
                                <span className="sr-only">{tDetail("noAnswer")}</span>
                              </span>
                            )}
                            {absent && (
                              <span title={tDetail("absent")} className="text-warning">
                                <CalendarOff className="h-4 w-4" aria-hidden />
                                <span className="sr-only">{tDetail("absent")}</span>
                              </span>
                            )}
                          </span>
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      {canManage && (
        <div className="flex flex-wrap items-center gap-2">
          {isOpen && (
            <ConfirmActionButton
              action={closeDatePollAction.bind(null, bandId, pollId)}
              label={tDetail("closePoll")}
              confirmMessage={tDetail("closeConfirm")}
              icon={<Lock className="h-4 w-4" />}
            />
          )}
          {!isOpen && !poll.eventId && (
            <form action={reopenDatePollAction.bind(null, bandId, pollId)}>
              <Button type="submit" variant="secondary" size="sm">
                <RotateCcw className="h-4 w-4" />
                {tDetail("reopen")}
              </Button>
            </form>
          )}
          <DeleteButton
            action={deleteDatePollAction.bind(null, bandId, pollId)}
            label={tDetail("delete")}
            confirmMessage={tDetail("deleteConfirm")}
          />
        </div>
      )}
    </div>
  );
}
