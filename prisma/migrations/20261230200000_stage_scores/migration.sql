-- AlterTable
ALTER TABLE "SongFile" ADD COLUMN "forStage" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "StageTrack" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "trackName" TEXT NOT NULL,
    "trackIndex" INTEGER NOT NULL,
    "songId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    CONSTRAINT "StageTrack_songId_fkey" FOREIGN KEY ("songId") REFERENCES "Song" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "StageTrack_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "StageTrack_songId_userId_key" ON "StageTrack"("songId", "userId");
