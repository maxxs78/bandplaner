-- CreateTable
CREATE TABLE "DatePoll" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "title" TEXT NOT NULL,
    "type" TEXT NOT NULL DEFAULT 'REHEARSAL',
    "location" TEXT,
    "description" TEXT,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "closedAt" DATETIME,
    "bandId" TEXT NOT NULL,
    "locationId" TEXT,
    "createdById" TEXT,
    "eventId" TEXT,
    CONSTRAINT "DatePoll_bandId_fkey" FOREIGN KEY ("bandId") REFERENCES "Band" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "DatePoll_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "Location" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "DatePoll_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "DatePoll_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "DatePollOption" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "startsAt" DATETIME NOT NULL,
    "endsAt" DATETIME NOT NULL,
    "order" INTEGER NOT NULL,
    "pollId" TEXT NOT NULL,
    CONSTRAINT "DatePollOption_pollId_fkey" FOREIGN KEY ("pollId") REFERENCES "DatePoll" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "DatePollVote" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "status" TEXT NOT NULL,
    "updatedAt" DATETIME NOT NULL,
    "optionId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    CONSTRAINT "DatePollVote_optionId_fkey" FOREIGN KEY ("optionId") REFERENCES "DatePollOption" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "DatePollVote_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Band" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "imageUrl" TEXT,
    "genre" TEXT,
    "bio" TEXT,
    "location" TEXT,
    "contactEmail" TEXT,
    "websiteUrl" TEXT,
    "instagramUrl" TEXT,
    "facebookUrl" TEXT,
    "spotifyUrl" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "equipmentEnabled" BOOLEAN NOT NULL DEFAULT true,
    "packlistsEnabled" BOOLEAN NOT NULL DEFAULT true,
    "financeEnabled" BOOLEAN NOT NULL DEFAULT false,
    "communicationEnabled" BOOLEAN NOT NULL DEFAULT false,
    "mediaPlayerEnabled" BOOLEAN NOT NULL DEFAULT false,
    "keyDetectionEnabled" BOOLEAN NOT NULL DEFAULT true,
    "financeSettlementMode" TEXT NOT NULL DEFAULT 'NO_BALANCE',
    "defaultGuestAccessDays" INTEGER,
    "publicFileLinksEnabled" BOOLEAN NOT NULL DEFAULT true,
    "locationsEnabled" BOOLEAN NOT NULL DEFAULT false,
    "rehearsalTrackingEnabled" BOOLEAN NOT NULL DEFAULT false,
    "chatEnabled" BOOLEAN NOT NULL DEFAULT false,
    "datePollsEnabled" BOOLEAN NOT NULL DEFAULT false
);
INSERT INTO "new_Band" ("bio", "chatEnabled", "communicationEnabled", "contactEmail", "createdAt", "defaultGuestAccessDays", "equipmentEnabled", "facebookUrl", "financeEnabled", "financeSettlementMode", "genre", "id", "imageUrl", "instagramUrl", "keyDetectionEnabled", "location", "locationsEnabled", "mediaPlayerEnabled", "name", "packlistsEnabled", "publicFileLinksEnabled", "rehearsalTrackingEnabled", "spotifyUrl", "websiteUrl") SELECT "bio", "chatEnabled", "communicationEnabled", "contactEmail", "createdAt", "defaultGuestAccessDays", "equipmentEnabled", "facebookUrl", "financeEnabled", "financeSettlementMode", "genre", "id", "imageUrl", "instagramUrl", "keyDetectionEnabled", "location", "locationsEnabled", "mediaPlayerEnabled", "name", "packlistsEnabled", "publicFileLinksEnabled", "rehearsalTrackingEnabled", "spotifyUrl", "websiteUrl" FROM "Band";
DROP TABLE "Band";
ALTER TABLE "new_Band" RENAME TO "Band";
CREATE TABLE "new_Membership" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "role" TEXT NOT NULL DEFAULT 'MEMBER',
    "guestUntil" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "userId" TEXT NOT NULL,
    "bandId" TEXT NOT NULL,
    "defaultPayoutAmountCents" INTEGER,
    "notifyOnNewEvent" BOOLEAN NOT NULL DEFAULT true,
    "notifyOnEventChange" BOOLEAN NOT NULL DEFAULT true,
    "notifyOnSongProposal" BOOLEAN NOT NULL DEFAULT true,
    "notifyOnNewFile" BOOLEAN NOT NULL DEFAULT true,
    "notifyOnFinanceAllocation" BOOLEAN NOT NULL DEFAULT true,
    "notifyOnNewPoll" BOOLEAN NOT NULL DEFAULT true,
    CONSTRAINT "Membership_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Membership_bandId_fkey" FOREIGN KEY ("bandId") REFERENCES "Band" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_Membership" ("bandId", "createdAt", "defaultPayoutAmountCents", "guestUntil", "id", "notifyOnEventChange", "notifyOnFinanceAllocation", "notifyOnNewEvent", "notifyOnNewFile", "notifyOnSongProposal", "role", "userId") SELECT "bandId", "createdAt", "defaultPayoutAmountCents", "guestUntil", "id", "notifyOnEventChange", "notifyOnFinanceAllocation", "notifyOnNewEvent", "notifyOnNewFile", "notifyOnSongProposal", "role", "userId" FROM "Membership";
DROP TABLE "Membership";
ALTER TABLE "new_Membership" RENAME TO "Membership";
CREATE UNIQUE INDEX "Membership_userId_bandId_key" ON "Membership"("userId", "bandId");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE UNIQUE INDEX "DatePoll_eventId_key" ON "DatePoll"("eventId");

-- CreateIndex
CREATE INDEX "DatePoll_bandId_status_idx" ON "DatePoll"("bandId", "status");

-- CreateIndex
CREATE INDEX "DatePollOption_pollId_idx" ON "DatePollOption"("pollId");

-- CreateIndex
CREATE UNIQUE INDEX "DatePollVote_optionId_userId_key" ON "DatePollVote"("optionId", "userId");
