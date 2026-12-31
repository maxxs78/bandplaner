import { cache } from "react";
import { getEnabledFeatures, type BandFeatureFlags } from "@/lib/features";
import { prisma } from "@/lib/prisma";
import { enabledStemModels, type StemModelFlags, type StemModelId } from "@/lib/stem-models";

/** Modelle, die der Server-Admin fuer die Bands freigegeben hat. */
export const getServerStemModels = cache(async (): Promise<StemModelId[]> => {
  const settings = await prisma.serverSettings.findUnique({
    where: { id: "singleton" },
    select: { stemModel4Enabled: true, stemModel6Enabled: true },
  });
  return settings ? enabledStemModels(settings) : [];
});

/** Modelle, mit denen diese Band trennen darf: vom Server freigegeben und in der Band eingeschaltet. */
export async function getBandStemModels(band: BandFeatureFlags & StemModelFlags): Promise<StemModelId[]> {
  if (!getEnabledFeatures(band).stems) return [];
  const allowed = await getServerStemModels();
  return enabledStemModels(band).filter((id) => allowed.includes(id));
}
