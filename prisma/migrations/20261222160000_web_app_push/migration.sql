-- AlterTable
ALTER TABLE "ServerSettings" ADD COLUMN "pwaEnabled" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "ServerSettings" ADD COLUMN "pushEnabled" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "ServerSettings" ADD COLUMN "vapidPublicKey" TEXT;
ALTER TABLE "ServerSettings" ADD COLUMN "vapidPrivateKey" TEXT;

-- CreateTable
CREATE TABLE "PushSubscription" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "endpoint" TEXT NOT NULL,
    "p256dh" TEXT NOT NULL,
    "auth" TEXT NOT NULL,
    "deviceLabel" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "userId" TEXT NOT NULL,
    CONSTRAINT "PushSubscription_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "PushSubscription_endpoint_key" ON "PushSubscription"("endpoint");

-- CreateIndex
CREATE INDEX "PushSubscription_userId_idx" ON "PushSubscription"("userId");
