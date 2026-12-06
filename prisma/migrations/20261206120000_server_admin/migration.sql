-- AlterTable
ALTER TABLE "User" ADD COLUMN "isServerAdmin" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "User" ADD COLUMN "canCreateBands" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "ServerSettings" (
    "id" TEXT NOT NULL PRIMARY KEY DEFAULT 'singleton',
    "bandCreationPolicy" TEXT NOT NULL DEFAULT 'ALL',
    "updatedAt" DATETIME NOT NULL
);

-- Backfill: das aelteste Konto (Betreiber:in) wird Server-Admin.
UPDATE "User" SET "isServerAdmin" = true
WHERE "id" = (SELECT "id" FROM "User" ORDER BY "createdAt" ASC, "id" ASC LIMIT 1);

-- Bestehende Installationen behalten das bisherige Verhalten (alle duerfen Bands anlegen).
INSERT INTO "ServerSettings" ("id", "bandCreationPolicy", "updatedAt")
VALUES ('singleton', 'ALL', CURRENT_TIMESTAMP);
