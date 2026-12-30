-- CreateTable
CREATE TABLE "ScoreSync" (
    "recordingId" TEXT NOT NULL PRIMARY KEY,
    "scoreFileId" TEXT NOT NULL,
    "anchors" TEXT NOT NULL,
    "steady" BOOLEAN NOT NULL DEFAULT false,
    "grid" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "updatedById" TEXT,
    CONSTRAINT "ScoreSync_recordingId_fkey" FOREIGN KEY ("recordingId") REFERENCES "SongFile" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ScoreSync_scoreFileId_fkey" FOREIGN KEY ("scoreFileId") REFERENCES "SongFile" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ScoreSync_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "ScoreSync_scoreFileId_idx" ON "ScoreSync"("scoreFileId");

