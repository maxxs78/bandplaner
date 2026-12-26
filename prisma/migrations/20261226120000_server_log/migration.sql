-- CreateTable
CREATE TABLE "ServerLogEntry" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "event" TEXT NOT NULL,
    "outcome" TEXT NOT NULL,
    "reason" TEXT,
    "detail" TEXT,
    "count" INTEGER NOT NULL DEFAULT 1,
    "subjectId" TEXT,
    "actorId" TEXT,
    CONSTRAINT "ServerLogEntry_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "ServerLogEntry_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "ServerLogEntry_createdAt_idx" ON "ServerLogEntry"("createdAt");

-- CreateIndex
CREATE INDEX "ServerLogEntry_subjectId_idx" ON "ServerLogEntry"("subjectId");

-- CreateIndex
CREATE INDEX "ServerLogEntry_actorId_idx" ON "ServerLogEntry"("actorId");

