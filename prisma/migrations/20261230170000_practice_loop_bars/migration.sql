-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_PracticeLoop" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "startSec" REAL,
    "endSec" REAL,
    "startBar" INTEGER,
    "endBar" INTEGER,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "songId" TEXT NOT NULL,
    "createdById" TEXT,
    CONSTRAINT "PracticeLoop_songId_fkey" FOREIGN KEY ("songId") REFERENCES "Song" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "PracticeLoop_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_PracticeLoop" ("createdAt", "createdById", "endSec", "id", "name", "songId", "startSec") SELECT "createdAt", "createdById", "endSec", "id", "name", "songId", "startSec" FROM "PracticeLoop";
DROP TABLE "PracticeLoop";
ALTER TABLE "new_PracticeLoop" RENAME TO "PracticeLoop";
CREATE INDEX "PracticeLoop_songId_idx" ON "PracticeLoop"("songId");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
