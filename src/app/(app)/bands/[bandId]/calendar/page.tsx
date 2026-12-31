import Link from "next/link";
import {
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameMonth,
  isToday,
  startOfMonth,
  startOfWeek,
} from "date-fns";
import { de, enUS } from "date-fns/locale";
import { ChevronLeft, ChevronRight, Download, Plus, Vote } from "lucide-react";
import { getLocale, getTranslations, getFormatter } from "next-intl/server";
import { requireMembership } from "@/lib/access";
import { prisma } from "@/lib/prisma";
import { getEnabledFeatures } from "@/lib/features";
import { absenceOverlapsOption, hasAnsweredAll } from "@/lib/date-polls";
import { Card, Badge } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  getEventTypeLabels,
  eventTypeBadgeVariant,
  eventTypeColor,
  eventPillClasses,
  isEventFullyConfirmed,
  eventLocationLabel,
} from "@/lib/event-colors";
import clsx from "clsx";

const dateFnsLocales = { de, en: enUS };

export default async function CalendarPage({
  params,
  searchParams,
}: {
  params: Promise<{ bandId: string }>;
  searchParams: Promise<{ view?: string; month?: string }>;
}) {
  const { bandId } = await params;
  const { user, membership, can } = await requireMembership(bandId);
  const canCreate = can("events", "CONTRIBUTE");
  // Terminumfragen: Einstieg im Kalender, mit Hinweis auf offene Umfragen, bei denen noch Antworten von mir fehlen.
  const pollsEnabled = getEnabledFeatures(membership.band).datePolls;
  const openPolls = pollsEnabled
    ? await prisma.datePoll.findMany({
        where: { bandId, status: "OPEN" },
        select: { options: { select: { votes: { where: { userId: user.id }, select: { userId: true } } } } },
      })
    : [];
  const polls = pollsEnabled
    ? { pending: openPolls.filter((p) => !hasAnsweredAll(p.options, user.id)).length, open: openPolls.length }
    : null;
  const sp = await searchParams;
  const view = sp.view === "month" ? "month" : "list";
  const t = await getTranslations("calendar");
  const tEventTypes = await getTranslations("calendar.eventTypes");
  const eventTypeLabels = getEventTypeLabels(tEventTypes);
  const intlFormat = await getFormatter();
  const locale = await getLocale();
  const dateFnsLocale = dateFnsLocales[locale as keyof typeof dateFnsLocales] ?? enUS;
  const weekdayLabels = [
    t("weekdays.mo"),
    t("weekdays.tu"),
    t("weekdays.we"),
    t("weekdays.th"),
    t("weekdays.fr"),
    t("weekdays.sa"),
    t("weekdays.su"),
  ];

  if (view === "month") {
    const monthDate = sp.month ? new Date(`${sp.month}-01T00:00:00`) : new Date();
    const gridStart = startOfWeek(startOfMonth(monthDate), { weekStartsOn: 1 });
    const gridEnd = endOfWeek(endOfMonth(monthDate), { weekStartsOn: 1 });
    const days = eachDayOfInterval({ start: gridStart, end: gridEnd });

    const [events, absences, totalMembers] = await Promise.all([
      prisma.event.findMany({
        where: { bandId, startsAt: { gte: gridStart, lte: gridEnd } },
        orderBy: { startsAt: "asc" },
        include: {
          participants: { select: { userId: true } },
          availabilities: { select: { userId: true, status: true } },
        },
      }),
      prisma.absence.findMany({
        where: { bandId, startDate: { lte: gridEnd }, endDate: { gte: gridStart } },
        select: { userId: true, startDate: true, endDate: true },
      }),
      prisma.membership.count({ where: { bandId } }),
    ]);

    const eventsByDay = new Map<string, typeof events>();
    for (const event of events) {
      const key = format(event.startsAt, "yyyy-MM-dd");
      eventsByDay.set(key, [...(eventsByDay.get(key) ?? []), event]);
    }

    const absentCountByDay = new Map<string, number>();
    for (const day of days) {
      const key = format(day, "yyyy-MM-dd");
      const absentUserIds = new Set(
        absences.filter((a) => absenceOverlapsOption(a, { startsAt: day, endsAt: day })).map((a) => a.userId)
      );
      absentCountByDay.set(key, absentUserIds.size);
    }

    const prevMonth = format(addMonths(monthDate, -1), "yyyy-MM");
    const nextMonth = format(addMonths(monthDate, 1), "yyyy-MM");

    return (
      <div>
        <CalendarHeader bandId={bandId} view={view} canCreate={canCreate} t={t} polls={polls} />
        <div className="mt-4 flex items-center justify-between">
          <Link href={`/bands/${bandId}/calendar?view=month&month=${prevMonth}`}>
            <Button variant="secondary" size="sm">
              <ChevronLeft className="h-4 w-4" />
              {t("prev")}
            </Button>
          </Link>
          <h2 className="font-semibold text-foreground">
            {format(monthDate, "MMMM yyyy", { locale: dateFnsLocale })}
          </h2>
          <Link href={`/bands/${bandId}/calendar?view=month&month=${nextMonth}`}>
            <Button variant="secondary" size="sm">
              {t("next")}
              <ChevronRight className="h-4 w-4" />
            </Button>
          </Link>
        </div>

        {totalMembers > 0 && (
          <p className="mt-3 text-xs text-muted">{t("absenceLegend")}</p>
        )}

        <div className="mt-2 grid grid-cols-7 gap-px overflow-hidden rounded-lg border border-border bg-border text-xs">
          {weekdayLabels.map((d) => (
            <div key={d} className="bg-surface-muted px-2 py-1.5 text-center font-medium text-muted">
              {d}
            </div>
          ))}
          {days.map((day) => {
            const key = format(day, "yyyy-MM-dd");
            const dayEvents = eventsByDay.get(key) ?? [];
            const absentCount = absentCountByDay.get(key) ?? 0;
            const absentRatio = totalMembers > 0 ? absentCount / totalMembers : 0;
            const cellStyle: React.CSSProperties | undefined =
              absentCount > 0
                ? {
                    backgroundColor: `color-mix(in srgb, var(--warning) ${Math.round(
                      15 + absentRatio * 65
                    )}%, var(--surface))`,
                  }
                : undefined;
            return (
              <div
                key={key}
                title={
                  absentCount > 0
                    ? t("absentTitle", { count: absentCount, total: totalMembers })
                    : undefined
                }
                className={clsx(
                  "min-h-[90px] p-1.5",
                  !cellStyle && "bg-surface",
                  !isSameMonth(day, monthDate) && "opacity-40"
                )}
                style={cellStyle}
              >
                <p
                  className={clsx(
                    "mb-1 inline-flex h-5 w-5 items-center justify-center rounded-full text-xs",
                    isToday(day) && "bg-primary text-primary-foreground font-semibold"
                  )}
                >
                  {format(day, "d")}
                </p>
                <div className="space-y-1">
                  {dayEvents.map((event) => {
                    const allConfirmed = isEventFullyConfirmed(
                      event.participants.map((p) => p.userId),
                      event.availabilities
                    );
                    return (
                      <Link
                        key={event.id}
                        href={`/bands/${bandId}/calendar/${event.id}`}
                        className={clsx(
                          "block truncate rounded px-1 py-0.5 font-medium",
                          eventPillClasses(event.type, allConfirmed)
                        )}
                      >
                        {format(event.startsAt, "HH:mm")} {event.title}
                      </Link>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  const events = await prisma.event.findMany({
    where: { bandId },
    orderBy: { startsAt: "asc" },
    include: {
      participants: { select: { userId: true } },
      availabilities: { select: { userId: true, status: true } },
      place: { select: { name: true } },
    },
  });

  const now = new Date();
  const upcoming = events.filter((e) => e.startsAt >= now);
  const past = events.filter((e) => e.startsAt < now).reverse();

  return (
    <div>
      <CalendarHeader bandId={bandId} view={view} canCreate={canCreate} t={t} polls={polls} />

      <div className="mt-6 space-y-6">
        <section>
          <h2 className="font-semibold text-foreground">{t("upcoming")}</h2>
          <div className="mt-3 space-y-2">
            {upcoming.length === 0 && (
              <Card className="text-sm text-muted">{t("noUpcomingEvents")}</Card>
            )}
            {upcoming.map((event) => (
              <EventRow key={event.id} bandId={bandId} event={event} eventTypeLabels={eventTypeLabels} format={intlFormat} />
            ))}
          </div>
        </section>

        {past.length > 0 && (
          <section>
            <h2 className="font-semibold text-foreground">{t("past")}</h2>
            <div className="mt-3 space-y-2">
              {past.map((event) => (
                <EventRow key={event.id} bandId={bandId} event={event} eventTypeLabels={eventTypeLabels} format={intlFormat} />
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}

function CalendarHeader({
  bandId,
  view,
  canCreate,
  t,
  polls,
}: {
  bandId: string;
  view: string;
  canCreate: boolean;
  t: (key: string) => string;
  /** null = Terminumfragen-Modul aus; sonst Anzahl offener Umfragen und davon noch unbeantwortete. */
  polls: { pending: number; open: number } | null;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex gap-1 rounded-lg border border-border p-1">
        <Link href={`/bands/${bandId}/calendar?view=list`}>
          <span
            className={clsx(
              "inline-block rounded-md px-3 py-1 text-sm",
              view === "list" ? "bg-primary text-primary-foreground" : "text-muted"
            )}
          >
            {t("viewList")}
          </span>
        </Link>
        <Link href={`/bands/${bandId}/calendar?view=month`}>
          <span
            className={clsx(
              "inline-block rounded-md px-3 py-1 text-sm",
              view === "month" ? "bg-primary text-primary-foreground" : "text-muted"
            )}
          >
            {t("viewMonth")}
          </span>
        </Link>
      </div>
      <div className="flex gap-2">
        <a href={`/api/bands/${bandId}/calendar.ics`} target="_blank" rel="noreferrer">
          <Button variant="secondary" size="sm">
            <Download className="h-4 w-4" />
            {t("icsFeed")}
          </Button>
        </a>
        {polls && (
          <Link href={`/bands/${bandId}/calendar/polls`}>
            <Button variant="secondary" size="sm">
              <Vote className="h-4 w-4" />
              {t("polls")}
              {polls.pending > 0 && (
                <span className="ml-0.5 inline-flex min-w-5 items-center justify-center rounded-full bg-primary px-1.5 text-xs font-semibold text-primary-foreground">
                  {polls.pending}
                </span>
              )}
            </Button>
          </Link>
        )}
        {canCreate && (
          <Link href={`/bands/${bandId}/calendar/new`}>
            <Button size="sm">
              <Plus className="h-4 w-4" />
              {t("newEvent")}
            </Button>
          </Link>
        )}
      </div>
    </div>
  );
}

function EventRow({
  bandId,
  event,
  eventTypeLabels,
  format,
}: {
  bandId: string;
  event: {
    id: string;
    title: string;
    type: string;
    startsAt: Date;
    location: string | null;
    place: { name: string } | null;
    participants: { userId: string }[];
    availabilities: { userId: string; status: string }[];
  };
  eventTypeLabels: Record<string, string>;
  format: Awaited<ReturnType<typeof getFormatter>>;
}) {
  const allConfirmed = isEventFullyConfirmed(
    event.participants.map((p) => p.userId),
    event.availabilities
  );
  const color = eventTypeColor(event.type);
  const locationLabel = eventLocationLabel(event);

  return (
    <Link href={`/bands/${bandId}/calendar/${event.id}`}>
      <Card
        className={clsx(
          "flex items-center justify-between gap-3 border-l-4 transition hover:border-primary",
          allConfirmed && color.bgSoft
        )}
        style={{ borderLeftColor: color.borderVar }}
      >
        <div>
          <p className="font-medium text-foreground">{event.title}</p>
          <p className="text-sm text-muted">
            {format.dateTime(event.startsAt, { dateStyle: "medium", timeStyle: "short" })}
            {locationLabel ? ` · ${locationLabel}` : ""}
          </p>
        </div>
        <Badge variant={eventTypeBadgeVariant[event.type]}>{eventTypeLabels[event.type]}</Badge>
      </Card>
    </Link>
  );
}
