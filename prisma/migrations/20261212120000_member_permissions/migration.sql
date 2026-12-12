-- Rechte-Matrix fuer Bandmitglieder (siehe Band.memberPermissions)
ALTER TABLE "Band" ADD COLUMN "memberPermissions" TEXT NOT NULL DEFAULT '{}';
