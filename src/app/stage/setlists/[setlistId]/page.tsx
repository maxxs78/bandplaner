import { notFound, redirect } from "next/navigation";
import { requireMembership } from "@/lib/access";
import { getEnabledFeatures } from "@/lib/features";
import { prisma } from "@/lib/prisma";
import { STAGE_PACKET_VERSION, buildStations, resolveActiveEventId, stageSongInclude } from "@/lib/stage-data";
import { ownInstruments } from "@/lib/score/stage-roles";
import { StageView } from "@/components/stage-view";

/** Buehnenseite einer Setlist - wie der Druck ohne Kopfzeile und Navigation. */
export default async function StageSetlistPage({
  params,
  searchParams,
}: {
  params: Promise<{ setlistId: string }>;
  searchParams: Promise<{ eventId?: string }>;
}) {
  const { setlistId } = await params;
  const { eventId } = await searchParams;

  const meta = await prisma.setlist.findUnique({ where: { id: setlistId }, select: { bandId: true } });
  if (!meta) notFound();
  const { user, membership } = await requireMembership(meta.bandId);
  const setlistHref = `/bands/${meta.bandId}/setlists/${setlistId}`;
  const features = getEnabledFeatures(membership.band);
  if (!features.metronome) redirect(setlistHref);

  const setlist = await prisma.setlist.findUnique({
    where: { id: setlistId },
    include: {
      events: { orderBy: { startsAt: "asc" }, select: { id: true, startsAt: true } },
      items: {
        orderBy: { order: "asc" },
        include: {
          song: { include: stageSongInclude(user.id) },
          annotations: { where: { userId: user.id }, select: { note: true } },
          eventAnnotations: { where: { userId: user.id }, select: { eventId: true, note: true } },
        },
      },
    },
  });
  if (!setlist) notFound();

  const activeEventId = resolveActiveEventId(setlist.events, eventId, new Date());
  return (
    <StageView
      packet={{
        version: STAGE_PACKET_VERSION,
        title: setlist.name,
        backHref: `${setlistHref}?eventId=${activeEventId ?? "none"}`,
        instruments: await ownInstruments(meta.bandId, user.id),
        // Bewusst immer die aktuelle Liste: der eingefrorene Stand vergangener
        // Termine kennt weder Song-Verweis noch Taktart.
        stations: buildStations(
          setlist.items.map((item) => ({
            id: item.id,
            kind: item.kind,
            customTitle: item.customTitle,
            excludeFromNumbering: item.excludeFromNumbering,
            segueToNext: item.segueToNext,
            song: item.song,
            note:
              (activeEventId
                ? item.eventAnnotations.find((a) => a.eventId === activeEventId)
                : item.annotations[0]
              )?.note ?? null,
          })),
          features.mediaPlayer
        ),
      }}
    />
  );
}
