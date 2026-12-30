import { getTranslations, getFormatter } from "next-intl/server";
import { requireServerAdmin } from "@/lib/access";
import { prisma } from "@/lib/prisma";
import { isMailConfigured } from "@/lib/mail";
import { Card } from "@/components/ui/card";
import { AdminBandRow } from "@/components/admin/admin-band-row";
import { formatBytes } from "@/lib/format-bytes";

/**
 * Zentrale Bandverwaltung: zeigt bewusst nur Metadaten (Name, Anlage,
 * Mitgliederzahl, Speicher, Admins) und verlinkt nicht in die Band - die
 * Inhalte bleiben der Server-Administration verborgen, sofern sie nicht
 * selbst Mitglied ist.
 */
export default async function AdminBandsPage() {
  await requireServerAdmin();
  const t = await getTranslations("admin.bands");
  const format = await getFormatter();

  const bands = await prisma.band.findMany({
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      createdAt: true,
      _count: { select: { memberships: true } },
      memberships: {
        where: { role: "ADMIN" },
        orderBy: { createdAt: "asc" },
        select: { user: { select: { id: true, name: true, email: true } } },
      },
    },
  });

  const [songFileSizes, bandFileSizes, stemSizes] = await Promise.all([
    prisma.songFile.findMany({ select: { size: true, song: { select: { bandId: true } } } }),
    prisma.bandFile.groupBy({ by: ["bandId"], _sum: { size: true } }),
    prisma.stem.findMany({
      select: {
        stereoSize: true,
        monoSize: true,
        stemSet: { select: { songFile: { select: { song: { select: { bandId: true } } } } } },
      },
    }),
  ]);
  const storage = new Map<string, number>();
  for (const f of songFileSizes) storage.set(f.song.bandId, (storage.get(f.song.bandId) ?? 0) + f.size);
  for (const s of stemSizes) {
    const { bandId } = s.stemSet.songFile.song;
    storage.set(bandId, (storage.get(bandId) ?? 0) + s.stereoSize + s.monoSize);
  }
  for (const g of bandFileSizes) storage.set(g.bandId, (storage.get(g.bandId) ?? 0) + (g._sum.size ?? 0));

  const mailConfigured = isMailConfigured();

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold text-foreground">{t("title", { count: bands.length })}</h2>
        <p className="mt-1 text-sm text-muted">{t("hint")}</p>
      </div>
      {bands.length === 0 ? (
        <Card className="text-sm text-muted">{t("empty")}</Card>
      ) : (
        bands.map((band) => (
          <AdminBandRow
            key={band.id}
            band={{
              id: band.id,
              name: band.name,
              meta: t("meta", {
                members: band._count.memberships,
                date: format.dateTime(band.createdAt, { dateStyle: "medium" }),
                size: formatBytes(storage.get(band.id) ?? 0),
              }),
              admins: band.memberships.map((m) => m.user),
            }}
            mailConfigured={mailConfigured}
          />
        ))
      )}
    </div>
  );
}
