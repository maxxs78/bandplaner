-- AlterTable
ALTER TABLE "Band" ADD COLUMN "stemModel4Enabled" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "Band" ADD COLUMN "stemModel6Enabled" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "ServerSettings" ADD COLUMN "stemModel4Enabled" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "ServerSettings" ADD COLUMN "stemModel6Enabled" BOOLEAN NOT NULL DEFAULT false;
