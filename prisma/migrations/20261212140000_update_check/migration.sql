ALTER TABLE "ServerSettings" ADD COLUMN "updateCheckEnabled" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "ServerSettings" ADD COLUMN "updateCheckedAt" DATETIME;
ALTER TABLE "ServerSettings" ADD COLUMN "updateCheckResult" TEXT;
