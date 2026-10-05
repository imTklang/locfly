-- ATENÇÃO: favoritos antigos apontavam para CarOffer (catálogo de seed fictício, removido nesta migração).
-- Eles não têm equivalente em OfferSnapshot e são descartados.
DELETE FROM "Bookmark";

-- CreateEnum
CREATE TYPE "OfferSource" AS ENUM ('LIVE', 'ESTIMATED');

-- CreateEnum
CREATE TYPE "SearchStatus" AS ENUM ('PENDING', 'RUNNING', 'DONE', 'FAILED');

-- DropForeignKey
ALTER TABLE "Bookmark" DROP CONSTRAINT "Bookmark_carOfferId_fkey";

-- DropIndex
DROP INDEX "Bookmark_userId_carOfferId_key";

-- AlterTable
ALTER TABLE "Bookmark" DROP COLUMN "carOfferId",
ADD COLUMN     "offerSnapshotId" TEXT NOT NULL;

-- DropTable
DROP TABLE "CarOffer";

-- DropTable
DROP TABLE "SearchCache";

-- CreateTable
CREATE TABLE "Search" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "location" TEXT NOT NULL,
    "locationKey" TEXT NOT NULL,
    "startDate" DATE NOT NULL,
    "endDate" DATE NOT NULL,
    "status" "SearchStatus" NOT NULL DEFAULT 'PENDING',
    "hasLiveOffers" BOOLEAN NOT NULL DEFAULT false,
    "providers" JSONB NOT NULL DEFAULT '[]',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),

    CONSTRAINT "Search_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OfferSnapshot" (
    "id" TEXT NOT NULL,
    "searchId" TEXT NOT NULL,
    "provider" "Provider" NOT NULL,
    "groupCode" TEXT,
    "offerKey" TEXT NOT NULL,
    "locationKey" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "category" "Category" NOT NULL,
    "price" DECIMAL(10,2) NOT NULL,
    "prepaidPrice" DECIMAL(10,2),
    "transmission" TEXT,
    "hasAC" BOOLEAN,
    "seats" INTEGER,
    "deepLink" TEXT NOT NULL,
    "imageUrl" TEXT,
    "source" "OfferSource" NOT NULL,
    "capturedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OfferSnapshot_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Search_key_createdAt_idx" ON "Search"("key", "createdAt");

-- CreateIndex
CREATE INDEX "Search_createdAt_idx" ON "Search"("createdAt");

-- CreateIndex
CREATE INDEX "OfferSnapshot_offerKey_locationKey_capturedAt_idx" ON "OfferSnapshot"("offerKey", "locationKey", "capturedAt");

-- CreateIndex
CREATE INDEX "OfferSnapshot_searchId_idx" ON "OfferSnapshot"("searchId");

-- CreateIndex
CREATE INDEX "OfferSnapshot_capturedAt_idx" ON "OfferSnapshot"("capturedAt");

-- CreateIndex
CREATE UNIQUE INDEX "Bookmark_userId_offerSnapshotId_key" ON "Bookmark"("userId", "offerSnapshotId");

-- AddForeignKey
ALTER TABLE "OfferSnapshot" ADD CONSTRAINT "OfferSnapshot_searchId_fkey" FOREIGN KEY ("searchId") REFERENCES "Search"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Bookmark" ADD CONSTRAINT "Bookmark_offerSnapshotId_fkey" FOREIGN KEY ("offerSnapshotId") REFERENCES "OfferSnapshot"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

