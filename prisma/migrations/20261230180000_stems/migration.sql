-- AlterTable
ALTER TABLE "Band" ADD COLUMN "stemsEnabled" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "User" ADD COLUMN "ownStemLevel" TEXT NOT NULL DEFAULT 'QUIETER';

-- AlterTable
ALTER TABLE "BandLineupRole" ADD COLUMN "stemRole" TEXT;

-- CreateTable
CREATE TABLE "StemSet" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "durationSec" REAL NOT NULL,
    "origin" TEXT NOT NULL DEFAULT 'UPLOAD',
    "model" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "songFileId" TEXT NOT NULL,
    "songId" TEXT,
    "createdById" TEXT,
    CONSTRAINT "StemSet_songFileId_fkey" FOREIGN KEY ("songFileId") REFERENCES "SongFile" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "StemSet_songId_fkey" FOREIGN KEY ("songId") REFERENCES "Song" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "StemSet_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Stem" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "order" INTEGER NOT NULL,
    "role" TEXT NOT NULL,
    "name" TEXT,
    "stereoKey" TEXT,
    "stereoSize" INTEGER NOT NULL DEFAULT 0,
    "monoKey" TEXT,
    "monoSize" INTEGER NOT NULL DEFAULT 0,
    "stemSetId" TEXT NOT NULL,
    CONSTRAINT "Stem_stemSetId_fkey" FOREIGN KEY ("stemSetId") REFERENCES "StemSet" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "StemSet_songId_key" ON "StemSet"("songId");

-- CreateIndex
CREATE INDEX "StemSet_songFileId_idx" ON "StemSet"("songFileId");

-- CreateIndex
CREATE INDEX "Stem_stemSetId_idx" ON "Stem"("stemSetId");

