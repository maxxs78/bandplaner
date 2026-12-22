-- AlterTable
ALTER TABLE "Event" ADD COLUMN "responseDeadline" DATETIME;
ALTER TABLE "Event" ADD COLUMN "lastManualReminderAt" DATETIME;

-- AlterTable
ALTER TABLE "Membership" ADD COLUMN "notifyOnResponseReminder" BOOLEAN NOT NULL DEFAULT true;

-- CreateTable
CREATE TABLE "EventReminder" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "stage" INTEGER NOT NULL,
    "sentAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "eventId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    CONSTRAINT "EventReminder_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "EventReminder_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "EventReminder_eventId_userId_stage_key" ON "EventReminder"("eventId", "userId", "stage");

-- CreateIndex
CREATE INDEX "Event_responseDeadline_idx" ON "Event"("responseDeadline");
