import Form from "next/form";
import Link from "next/link";
import { getTranslations, getFormatter } from "next-intl/server";
import { requireServerAdmin } from "@/lib/access";
import { prisma } from "@/lib/prisma";
import {
  SERVER_LOG_CATEGORIES,
  SERVER_LOG_EVENTS,
  SERVER_LOG_OUTCOMES,
  SERVER_LOG_RETENTION_DAYS,
  eventsOfCategory,
  parseSettingsChange,
  type ServerLogReason,
} from "@/lib/server-log-events";
import { Badge, Card } from "@/components/ui/card";
import { Button, buttonClassName } from "@/components/ui/button";
import { Input, Label, Select } from "@/components/ui/input";
import type { Prisma } from "@/generated/prisma/client";

const PAGE_SIZE = 50;
const PERSON = { select: { id: true, name: true, email: true } } as const;

function first(value: string | string[] | undefined) {
  return (Array.isArray(value) ? value[0] : value) ?? "";
}

/** Server-Protokolle: nur lesend, damit Eintraege nicht nachtraeglich veraendert werden koennen. */
export default async function AdminLogsPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  await requireServerAdmin();
  const t = await getTranslations("admin.logs");
  const tPolicy = await getTranslations("admin.bandCreation.policies");
  const format = await getFormatter();

  const params = await searchParams;
  const category = SERVER_LOG_CATEGORIES.find((c) => c === first(params.category));
  const outcome = SERVER_LOG_OUTCOMES.find((o) => o === first(params.outcome));
  const query = first(params.q).trim().slice(0, 200);

  const person = { OR: [{ name: { contains: query } }, { email: { contains: query } }] };
  const where: Prisma.ServerLogEntryWhereInput = {
    ...(category && { event: { in: eventsOfCategory(category) } }),
    ...(outcome && { outcome }),
    ...(query && {
      OR: [
        { detail: { contains: query } },
        { loginName: { contains: query } },
        { ipAddress: { contains: query } },
        { subject: person },
        { actor: person },
      ],
    }),
  };

  const total = await prisma.serverLogEntry.count({ where });
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Math.min(pageCount, Math.max(1, Number.parseInt(first(params.page), 10) || 1));
  const entries = await prisma.serverLogEntry.findMany({
    where,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    skip: (page - 1) * PAGE_SIZE,
    take: PAGE_SIZE,
    include: { subject: PERSON, actor: PERSON },
  });

  const filtered = Boolean(category || outcome || query);
  const pageHref = (target: number) => ({
    pathname: "/admin/logs",
    query: {
      ...(category && { category }),
      ...(outcome && { outcome }),
      ...(query && { q: query }),
      ...(target > 1 && { page: target }),
    },
  });

  type Entry = (typeof entries)[number];
  const personLabel = (p: { name: string; email: string }) => `${p.name} (${p.email})`;

  // Diese Fehlschlaege gehoeren zu keinem Konto - sonst bedeutet ein fehlendes Konto "geloescht".
  const hadNoAccount = (entry: Entry) =>
    ["unknown_account", "ambiguous_name", "invalid_token", "limit_reached"].includes(entry.reason ?? "");
  const searchLink = (value: string) => (
    <Link
      href={{ pathname: "/admin/logs", query: { q: value } }}
      title={t("searchFor", { value })}
      className="break-all text-primary hover:underline"
    >
      {value}
    </Link>
  );

  function subjectText(entry: Entry) {
    if (entry.subject) return personLabel(entry.subject);
    if (!SERVER_LOG_EVENTS[entry.event].hasSubject) return null;
    return hadNoAccount(entry) ? t("unknownAccount") : t("deletedAccount");
  }

  function ipText(entry: Entry) {
    if (!SERVER_LOG_EVENTS[entry.event].isPublic || entry.reason === "limit_reached") return null;
    // Bei geloeschten Konten wurde die Adresse entfernt, sie war nicht unbekannt.
    return entry.subject || hadNoAccount(entry) ? t("ipUnknown") : null;
  }

  function actorText(entry: Entry) {
    if (entry.actor) return entry.actor.id === entry.subject?.id ? t("self") : personLabel(entry.actor);
    return SERVER_LOG_EVENTS[entry.event].hasActor ? t("deletedAccount") : null;
  }

  function detailText(entry: Entry) {
    if (!entry.detail || entry.event !== "SETTINGS_CHANGED") return entry.detail;
    return parseSettingsChange(entry.detail)
      .map(({ key, value }) => {
        const label =
          key === "bandCreationPolicy"
            ? tPolicy(`${value as "ALL" | "SELECTED" | "ADMINS_ONLY"}.label`)
            : key === "bandStorageQuotaGb"
              ? `${value} GB`
              : t(value === "true" ? "on" : "off");
        return `${t(`settings.${key}`)}: ${label}`;
      })
      .join(", ");
  }

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold text-foreground">{t("title", { count: total })}</h2>
        <p className="mt-1 text-sm text-muted">{t("hint", { days: SERVER_LOG_RETENTION_DAYS })}</p>
      </div>

      <Card>
        {/* key: setzt die Felder zurueck, wenn der Filter ueber einen Link geaendert wird. */}
        <Form
          key={`${category}|${outcome}|${query}`}
          action="/admin/logs"
          className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_2fr_auto] lg:items-end"
        >
          <div>
            <Label htmlFor="log-category">{t("filter.category")}</Label>
            <Select id="log-category" name="category" defaultValue={category ?? ""}>
              <option value="">{t("filter.all")}</option>
              {SERVER_LOG_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {t(`categories.${c}`)}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label htmlFor="log-outcome">{t("filter.outcome")}</Label>
            <Select id="log-outcome" name="outcome" defaultValue={outcome ?? ""}>
              <option value="">{t("filter.all")}</option>
              {SERVER_LOG_OUTCOMES.map((o) => (
                <option key={o} value={o}>
                  {t(`outcomes.${o}`)}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label htmlFor="log-query">{t("filter.search")}</Label>
            <Input
              id="log-query"
              name="q"
              type="search"
              maxLength={200}
              defaultValue={query}
              placeholder={t("filter.searchPlaceholder")}
            />
          </div>
          <div className="flex gap-2">
            <Button type="submit">{t("filter.apply")}</Button>
            {filtered && (
              <Link href="/admin/logs" className={buttonClassName("ghost")}>
                {t("filter.reset")}
              </Link>
            )}
          </div>
        </Form>
      </Card>

      {entries.length === 0 ? (
        <Card className="text-sm text-muted">{t(filtered ? "noMatches" : "empty")}</Card>
      ) : (
        <Card className="divide-y divide-border p-0">
          {entries.map((entry) => {
            const facts = [
              { label: t("subject"), value: subjectText(entry) },
              { label: t("actor"), value: actorText(entry) },
              { label: t("loginName"), value: entry.loginName && searchLink(entry.loginName) },
              { label: t("ipAddress"), value: entry.ipAddress ? searchLink(entry.ipAddress) : ipText(entry) },
              { label: t("reason"), value: entry.reason && t(`reasons.${entry.reason as ServerLogReason}`) },
              { label: t("detail"), value: detailText(entry) },
            ].filter((fact) => fact.value);
            return (
              <div key={entry.id} className="space-y-1 p-4 text-sm">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="font-medium text-foreground">{t(`events.${entry.event}`)}</span>
                  <Badge variant={entry.outcome === "SUCCESS" ? "success" : "danger"}>
                    {t(`outcomes.${entry.outcome}`)}
                  </Badge>
                  {entry.count > 1 && (
                    <span className="text-xs text-muted">{t("repeated", { count: entry.count })}</span>
                  )}
                  <time dateTime={entry.createdAt.toISOString()} className="text-xs text-muted sm:ml-auto">
                    {format.dateTime(entry.createdAt, { dateStyle: "medium", timeStyle: "medium" })}
                  </time>
                </div>
                {facts.length > 0 && (
                  <dl className="flex flex-wrap gap-x-5 gap-y-1 text-muted">
                    {facts.map((fact) => (
                      <div key={fact.label} className="min-w-0 break-words">
                        <dt className="inline">{fact.label}: </dt>
                        <dd className="inline text-foreground">{fact.value}</dd>
                      </div>
                    ))}
                  </dl>
                )}
              </div>
            );
          })}
        </Card>
      )}

      {pageCount > 1 && (
        <nav className="flex items-center justify-between gap-3 text-sm" aria-label={t("pagination.label")}>
          {page > 1 ? (
            <Link href={pageHref(page - 1)} className={buttonClassName("secondary", "sm")}>
              {t("pagination.newer")}
            </Link>
          ) : (
            <span />
          )}
          <span className="text-muted">{t("pagination.page", { page, pages: pageCount })}</span>
          {page < pageCount ? (
            <Link href={pageHref(page + 1)} className={buttonClassName("secondary", "sm")}>
              {t("pagination.older")}
            </Link>
          ) : (
            <span />
          )}
        </nav>
      )}
    </div>
  );
}
