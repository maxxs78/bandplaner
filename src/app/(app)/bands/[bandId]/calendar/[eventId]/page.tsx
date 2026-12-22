import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Pencil, Plus } from "lucide-react";
import { getTranslations, getFormatter } from "next-intl/server";
import { requireMembership } from "@/lib/access";
import { canEditOwned } from "@/lib/band-permissions";
import { prisma } from "@/lib/prisma";
import { StageMetronomeLink } from "@/components/stage-metronome-link";
import { getEnabledFeatures } from "@/lib/features";
import { Card, Badge } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  respondAvailabilityAction,
  sendReminderAction,
  deleteEventAction,
  uploadEventFileAction,
  saveLineupAction,
  addRehearsalSongAction,
  removeRehearsalSongAction,
  saveRehearsalSongNoteAction,
} from "../actions";
import { getRehearsalSongs } from "@/lib/rehearsal-songs";
import { RehearsalSongsEditor } from "@/components/rehearsal-songs-editor";
import {
  deleteBandFileAction,
  updateBandFileAction,
  linkBandFileToEventAction,
  unlinkBandFileFromEventAction,
} from "../../files/actions";
import { linkSetlistToEventAction, unlinkSetlistFromEventAction } from "../../setlists/actions";
import { linkPacklistToEventAction, unlinkPacklistFromEventAction } from "../../equipment/actions";
import { AvailabilityButtons } from "@/components/availability-buttons";
import { ReminderButton } from "@/components/reminder-button";
import { findOpenResponders } from "@/lib/event-reminders";
import { canRemind } from "@/lib/reminder-rules";
import { hasNotificationChannel } from "@/lib/notification-channels";
import { absenceOverlapsOption } from "@/lib/date-polls";
import { DeleteButton } from "@/components/delete-button";
import { WhatsAppShareButton } from "@/components/whatsapp-share-button";
import { MinimalFileUpload } from "@/components/band-file-upload";
import { FileList, type FileListItem } from "@/components/file-list";
import { AddressMap } from "@/components/address-map";
import { LineupEditor } from "@/components/lineup-editor";
import { getEventTypeLabels, eventTypeBadgeVariant, eventLocationLabel } from "@/lib/event-colors";
import { computeGigSettlementStatus } from "@/lib/gig-status";

const gigStatusVariant: Record<string, "success" | "danger" | "warning" | "default"> = {
  INQUIRY: "warning",
  CONFIRMED: "success",
  CANCELLED: "danger",
  DONE: "default",
};

const statusVariant: Record<string, "success" | "danger" | "warning"> = {
  YES: "success",
  NO: "danger",
  MAYBE: "warning",
};

export default async function EventDetailPage({
  params,
}: {
  params: Promise<{ bandId: string; eventId: string }>;
}) {
  const { bandId, eventId } = await params;
  const { user, membership, perms, can } = await requireMembership(bandId);
  const t = await getTranslations("calendar.detail");
  const tLocationForm = await getTranslations("locations.form");
  const tAvailability = await getTranslations("calendar.availability");
  const tReminders = await getTranslations("calendar.reminders");
  const tEventTypes = await getTranslations("calendar.eventTypes");
  const eventTypeLabels = getEventTypeLabels(tEventTypes);
  const format = await getFormatter();

  const event = await prisma.event.findUnique({
    where: { id: eventId, bandId },
    include: {
      availabilities: { include: { user: true } },
      participants: true,
      setlists: true,
      packlists: true,
      createdBy: true,
      place: { select: { id: true, name: true, address: true, latitude: true, longitude: true } },
      files: {
        orderBy: { createdAt: "desc" },
        include: {
          uploadedBy: { select: { name: true } },
          songs: { select: { id: true, title: true } },
          equipment: { select: { id: true, name: true } },
          locations: { select: { id: true, name: true } },
        },
      },
      lineup: { orderBy: { order: "asc" } },
      financeEntries: { include: { allocations: { select: { confirmedAt: true } } } },
    },
  });
  if (!event) notFound();

  const locationLabel = eventLocationLabel(event);

  const members = await prisma.membership.findMany({
    where: { bandId },
    include: { user: true },
  });

  const participantIds = new Set(event.participants.map((p) => p.userId));
  const isParticipant = participantIds.has(user.id);
  const participantMembers = members.filter((m) => participantIds.has(m.userId));
  const relevantAvailabilities = event.availabilities.filter((a) => participantIds.has(a.userId));

  const myAvailability = relevantAvailabilities.find((a) => a.userId === user.id);
  const respondedIds = new Set(relevantAvailabilities.map((a) => a.userId));
  const noResponse = participantMembers.filter((m) => !respondedIds.has(m.userId));

  const myAbsences = await prisma.absence.findMany({ where: { bandId, userId: user.id } });
  const myAbsence = myAbsences.find((a) => absenceOverlapsOption(a, event));

  const canLinkSetlists = can("setlists", "EDIT");
  const canLinkPacklists = can("equipment", "EDIT");
  const canAddFiles = can("files", "CONTRIBUTE");
  const canEditLocations = can("locations", "EDIT");
  const canTrackRehearsal = can("events", "CONTRIBUTE");
  const canEditLineup = can("lineup", "EDIT");
  const features = getEnabledFeatures(membership.band);
  const otherSetlists = canLinkSetlists
    ? await prisma.setlist.findMany({
        where: { bandId, NOT: { events: { some: { id: eventId } } } },
        include: { events: { select: { title: true } } },
        orderBy: { createdAt: "desc" },
      })
    : [];
  const otherPacklists =
    canLinkPacklists && features.packlists
      ? await prisma.packlist.findMany({
          where: { bandId, NOT: { events: { some: { id: eventId } } } },
          include: { events: { select: { title: true } } },
          orderBy: { createdAt: "desc" },
        })
      : [];
  const otherFiles = canAddFiles
    ? await prisma.bandFile.findMany({
        where: { bandId, NOT: { events: { some: { id: eventId } } } },
        orderBy: { createdAt: "desc" },
        select: { id: true, filename: true },
      })
    : [];
  const canEdit = canEditOwned(perms, "events", event.createdById, user.id);
  const now = new Date();
  const deadlinePassed = event.responseDeadline !== null && event.responseDeadline < now;
  const canNotify = await hasNotificationChannel();
  const remindableCount =
    canEdit && features.communication && canRemind(event, now)
      ? (await findOpenResponders(event)).filter((id) => id !== user.id).length
      : 0;
  const isAdmin = perms.role === "ADMIN" || perms.isFinanceAdmin;

  const showRehearsalSongs = features.rehearsalTracking && event.type === "REHEARSAL";
  const rehearsalSongs = showRehearsalSongs ? await getRehearsalSongs(eventId) : [];
  const rehearsalLibrary =
    showRehearsalSongs && canTrackRehearsal
      ? await prisma.song.findMany({
          where: { bandId, status: { notIn: ["PROPOSED", "ARCHIVED"] } },
          select: { id: true, title: true },
          orderBy: { title: "asc" },
        })
      : [];

  const shareText = [
    `${membership.band.name}: ${event.title}`,
    format.dateTime(event.startsAt, { dateStyle: "full", timeStyle: "short" }),
    locationLabel,
  ]
    .filter(Boolean)
    .join("\n");

  const files: FileListItem[] = event.files.map((f) => ({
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
    equipment: f.equipment,
    locations: f.locations,
    downloadHref: `/api/band-files/${f.id}`,
    deleteAction: deleteBandFileAction.bind(null, bandId, f.id),
    updateAction: updateBandFileAction.bind(null, bandId, f.id),
    unlinkAction: unlinkBandFileFromEventAction.bind(null, bandId, f.id, eventId),
  }));

  const isGig = event.type === "GIG";
  const settlementStatus = features.finance ? computeGigSettlementStatus(event.financeEntries) : "NONE";
  const lineupMembers = members.map((m) => ({ id: m.user.id, name: m.user.name }));

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <Link
          href={`/bands/${bandId}/calendar`}
          className="inline-flex items-center gap-1 text-sm text-muted hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" />
          {t("backToCalendar")}
        </Link>
        <div className="mt-2 flex items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <h1 className="text-2xl font-semibold text-foreground">{event.title}</h1>
            <p className="mt-1 text-sm text-muted">
              {format.dateTime(event.startsAt, { dateStyle: "full", timeStyle: "short" })}{" "}
              –{" "}
              {format.dateTime(event.endsAt, { timeStyle: "short" })}
              {locationLabel && (
                <>
                  {" · "}
                  {event.place && canEditLocations ? (
                    <Link
                      href={`/bands/${bandId}/locations/${event.place.id}/edit`}
                      className="text-foreground hover:text-primary hover:underline"
                    >
                      {locationLabel}
                    </Link>
                  ) : (
                    locationLabel
                  )}
                </>
              )}
            </p>
            {event.place?.address && <p className="text-sm text-muted">{event.place.address}</p>}
            {event.place?.latitude != null && event.place?.longitude != null && (
              <div className="mt-2 w-full max-w-xl">
                <AddressMap
                  latitude={event.place.latitude}
                  longitude={event.place.longitude}
                  interactive={false}
                  heightClassName="h-56"
                  pinAlt={tLocationForm("mapPinAlt")}
                />
              </div>
            )}
          </div>
          <div className="flex shrink-0 flex-col items-end gap-1.5">
            <Badge variant={eventTypeBadgeVariant[event.type]}>{eventTypeLabels[event.type]}</Badge>
            {isGig && event.gigStatus && (
              <Badge variant={gigStatusVariant[event.gigStatus]}>
                {t(`gigStatusValues.${event.gigStatus}`)}
              </Badge>
            )}
          </div>
        </div>
        {event.description && <p className="mt-3 text-sm text-foreground">{event.description}</p>}

        {isGig && (event.arrivalAt || event.soundcheckAt || event.technicalRequirements || settlementStatus !== "NONE") && (
          <div className="mt-3 space-y-1 text-sm text-muted">
            {event.arrivalAt && (
              <p>{t("gigArrivalAt", { time: format.dateTime(event.arrivalAt, { dateStyle: "medium", timeStyle: "short" }) })}</p>
            )}
            {event.soundcheckAt && (
              <p>{t("gigSoundcheckAt", { time: format.dateTime(event.soundcheckAt, { dateStyle: "medium", timeStyle: "short" }) })}</p>
            )}
            {event.technicalRequirements && (
              <p className="whitespace-pre-line text-foreground">{event.technicalRequirements}</p>
            )}
            {settlementStatus !== "NONE" && (
              <p>
                {settlementStatus === "DONE" ? t("settlementDone") : t("settlementOpen")}
              </p>
            )}
          </div>
        )}

        <div className="mt-4 flex flex-wrap items-center gap-2">
          {features.communication && <WhatsAppShareButton text={shareText} />}
          {canEdit && (
            <>
              <Link href={`/bands/${bandId}/calendar/${eventId}/edit`}>
                <Button variant="secondary" size="sm">
                  <Pencil className="h-4 w-4" />
                  {t("editButton")}
                </Button>
              </Link>
              <DeleteButton action={deleteEventAction.bind(null, bandId, eventId)} label={t("deleteButton")} />
            </>
          )}
        </div>
      </div>

      {myAbsence && (
        <Card className="border-warning/40 bg-warning/10 text-sm text-foreground">
          {t("absenceOverlap", {
            start: format.dateTime(myAbsence.startDate, { dateStyle: "medium" }),
            end: format.dateTime(myAbsence.endDate, { dateStyle: "medium" }),
          })}
        </Card>
      )}

      {isParticipant && (
        <Card>
          <h2 className="font-semibold text-foreground">{t("yourAvailability")}</h2>
          <div className="mt-3">
            <AvailabilityButtons
              action={respondAvailabilityAction.bind(null, bandId, eventId)}
              current={myAvailability?.status}
            />
          </div>
        </Card>
      )}

      <Card>
        <h2 className="font-semibold text-foreground">{t("responses")}</h2>
        <p className="mt-1 text-sm text-muted">{t("affectsMembers", { count: participantMembers.length })}</p>
        {event.responseDeadline && (
          <p className={deadlinePassed && noResponse.length > 0 ? "text-sm text-warning" : "text-sm text-muted"}>
            {tReminders(deadlinePassed ? "deadlinePassed" : "deadline", {
              date: format.dateTime(event.responseDeadline, { dateStyle: "full" }),
            })}
          </p>
        )}
        <div className="mt-3 space-y-2">
          {relevantAvailabilities.map((a) => (
            <div key={a.id} className="flex items-center justify-between text-sm">
              <span className="text-foreground">{a.user.name}</span>
              <Badge variant={statusVariant[a.status]}>{tAvailability(a.status)}</Badge>
            </div>
          ))}
          {noResponse.map((m) => (
            <div key={m.id} className="flex items-center justify-between text-sm">
              <span className="text-foreground">{m.user.name}</span>
              <Badge variant="default">{t("pending")}</Badge>
            </div>
          ))}
        </div>
        {remindableCount > 0 && (
          <div className="mt-4 border-t border-border pt-3">
            <ReminderButton
              action={sendReminderAction.bind(null, bandId, eventId)}
              count={remindableCount}
              disabled={!canNotify}
            />
            <p className="mt-1 text-xs text-muted">
              {!canNotify
                ? tReminders("noMail")
                : event.lastManualReminderAt
                  ? tReminders("lastSent", {
                      date: format.dateTime(event.lastManualReminderAt, { dateStyle: "medium", timeStyle: "short" }),
                    })
                  : tReminders("hint")}
            </p>
          </div>
        )}
      </Card>

      {isGig && (
        <Card>
          <h2 className="font-semibold text-foreground">{t("lineup.title")}</h2>
          <p className="mt-1 text-sm text-muted">{t("lineup.hint")}</p>
          <div className="mt-3">
            <LineupEditor
              key={event.lineup.map((l) => l.id).join(",")}
              action={saveLineupAction.bind(null, bandId, eventId)}
              initialEntries={event.lineup.map((l) => ({
                role: l.role,
                assignedToId: l.assignedToId,
                assignedToName: l.assignedToName,
              }))}
              members={lineupMembers}
              readOnly={!canEditLineup}
            />
          </div>
        </Card>
      )}

      <Card>
        <div className="flex items-center justify-between">
          <h2 className="font-semibold text-foreground">{t("setlists")}</h2>
          {canLinkSetlists && (
            <Link href={`/bands/${bandId}/setlists/new?eventId=${eventId}`}>
              <Button variant="secondary" size="sm">
                <Plus className="h-4 w-4" />
                {t("setlistButton")}
              </Button>
            </Link>
          )}
        </div>
        <div className="mt-3 space-y-2">
          {event.setlists.length === 0 && (
            <p className="text-sm text-muted">{t("noSetlistLinked")}</p>
          )}
          {event.setlists.map((s) => (
            <div
              key={s.id}
              className="flex items-center justify-between gap-2 rounded-lg border border-border px-3 py-2 text-sm"
            >
              <Link
                href={`/bands/${bandId}/setlists/${s.id}?eventId=${eventId}`}
                className="flex-1 text-foreground hover:text-primary"
              >
                {s.name}
              </Link>
              {features.metronome && (
                <StageMetronomeLink href={`/stage/setlists/${s.id}?eventId=${eventId}`} />
              )}
              {canLinkSetlists && (
                <form action={unlinkSetlistFromEventAction.bind(null, bandId, s.id, eventId)}>
                  <button type="submit" className="text-xs text-muted hover:text-danger">
                    {t("unlink")}
                  </button>
                </form>
              )}
            </div>
          ))}
        </div>
        {canLinkSetlists && otherSetlists.length > 0 && (
          <form
            action={linkSetlistToEventAction.bind(null, bandId, eventId)}
            className="mt-3 flex flex-wrap items-center gap-2 border-t border-border pt-3"
          >
            <select
              name="setlistId"
              defaultValue=""
              required
              className="min-w-0 flex-1 rounded-lg border border-border bg-surface px-2 py-1.5 text-sm text-foreground"
            >
              <option value="" disabled>
                {t("linkExistingSetlist")}
              </option>
              {otherSetlists.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                  {s.events.length > 0
                    ? t("alsoLinkedLabel", { titles: s.events.map((e) => e.title).join(", ") })
                    : ""}
                </option>
              ))}
            </select>
            <button
              type="submit"
              className="rounded-lg border border-border px-3 py-1.5 text-sm font-medium text-foreground hover:border-primary"
            >
              {t("link")}
            </button>
          </form>
        )}
      </Card>

      {showRehearsalSongs && (
        <Card>
          <h2 className="font-semibold text-foreground">{t("rehearsalSongs.title")}</h2>
          <p className="mt-1 text-sm text-muted">{t("rehearsalSongs.hint")}</p>
          {canTrackRehearsal ? (
            <RehearsalSongsEditor
              bandId={bandId}
              entries={rehearsalSongs}
              librarySongs={rehearsalLibrary}
              addAction={addRehearsalSongAction.bind(null, bandId, eventId)}
              removeAction={removeRehearsalSongAction.bind(null, bandId, eventId)}
              saveNoteAction={saveRehearsalSongNoteAction.bind(null, bandId, eventId)}
            />
          ) : rehearsalSongs.length === 0 ? (
            <p className="mt-3 text-sm text-muted">{t("rehearsalSongs.empty")}</p>
          ) : (
            <ul className="mt-3 space-y-1.5">
              {rehearsalSongs.map((e) => (
                <li
                  key={e.songId}
                  className="flex items-center justify-between gap-2 rounded-lg border border-border px-3 py-2 text-sm"
                >
                  <Link
                    href={`/bands/${bandId}/songs/${e.songId}`}
                    className="min-w-0 truncate text-foreground hover:underline"
                  >
                    {e.title}
                  </Link>
                  {e.note && <span className="shrink-0 text-xs italic text-muted">{e.note}</span>}
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}

      {features.packlists && (
        <Card>
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-foreground">{t("packlists")}</h2>
            {canLinkPacklists && (
              <Link href={`/bands/${bandId}/equipment/packlists?eventId=${eventId}`}>
                <Button variant="secondary" size="sm">
                  <Plus className="h-4 w-4" />
                  {t("packlistButton")}
                </Button>
              </Link>
            )}
          </div>
          <div className="mt-3 space-y-2">
            {event.packlists.length === 0 && (
              <p className="text-sm text-muted">{t("noPacklistLinked")}</p>
            )}
            {event.packlists.map((p) => (
              <div
                key={p.id}
                className="flex items-center justify-between gap-2 rounded-lg border border-border px-3 py-2 text-sm"
              >
                <Link
                  href={`/bands/${bandId}/equipment/packlists/${p.id}?eventId=${eventId}`}
                  className="flex-1 text-foreground hover:text-primary"
                >
                  {p.name}
                </Link>
                {canLinkPacklists && (
                  <form action={unlinkPacklistFromEventAction.bind(null, bandId, p.id, eventId)}>
                    <button type="submit" className="text-xs text-muted hover:text-danger">
                      {t("unlink")}
                    </button>
                  </form>
                )}
              </div>
            ))}
          </div>
          {canLinkPacklists && otherPacklists.length > 0 && (
            <form
              action={linkPacklistToEventAction.bind(null, bandId, eventId)}
              className="mt-3 flex flex-wrap items-center gap-2 border-t border-border pt-3"
            >
              <select
                name="packlistId"
                defaultValue=""
                required
                className="min-w-0 flex-1 rounded-lg border border-border bg-surface px-2 py-1.5 text-sm text-foreground"
              >
                <option value="" disabled>
                  {t("linkExistingPacklist")}
                </option>
                {otherPacklists.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                    {p.events.length > 0
                      ? t("alsoLinkedLabel", { titles: p.events.map((e) => e.title).join(", ") })
                      : ""}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                className="rounded-lg border border-border px-3 py-1.5 text-sm font-medium text-foreground hover:border-primary"
              >
                {t("link")}
              </button>
            </form>
          )}
        </Card>
      )}

      <Card>
        <h2 className="font-semibold text-foreground">{t("files")}</h2>
        {canAddFiles && (
          <div className="mt-3">
            <MinimalFileUpload
              action={uploadEventFileAction.bind(null, bandId, eventId)}
              publicLinksEnabled={membership.band.publicFileLinksEnabled}
            />
          </div>
        )}
        <div className="mt-3">
          <FileList
            files={files}
            currentUserId={user.id}
            isAdmin={isAdmin}
            equipmentEnabled={features.equipment}
            locationsEnabled={features.locations}
            publicLinksEnabled={membership.band.publicFileLinksEnabled}
          />
        </div>
        {canAddFiles && otherFiles.length > 0 && (
          <form
            action={linkBandFileToEventAction.bind(null, bandId, eventId)}
            className="mt-3 flex flex-wrap items-center gap-2 border-t border-border pt-3"
          >
            <select
              name="fileId"
              defaultValue=""
              required
              className="min-w-0 flex-1 rounded-lg border border-border bg-surface px-2 py-1.5 text-sm text-foreground"
            >
              <option value="" disabled>
                {t("linkExistingFile")}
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
              {t("link")}
            </button>
          </form>
        )}
      </Card>
    </div>
  );
}
