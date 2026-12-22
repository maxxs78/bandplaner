ALTER TABLE "Band" ADD COLUMN "metronomeEnabled" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Song" ADD COLUMN "clickPattern" TEXT;
ALTER TABLE "Song" ADD COLUMN "clickSubdivision" INTEGER;
ALTER TABLE "Song" ADD COLUMN "clickBeatUnit" TEXT;
