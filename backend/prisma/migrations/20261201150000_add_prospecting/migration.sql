CREATE TYPE "ProspectingSearchStatus" AS ENUM ('RUNNING', 'COMPLETED', 'FAILED');

CREATE TABLE "ProspectingSearch" (
  "id" UUID NOT NULL,
  "userId" UUID NOT NULL,
  "runningUserId" UUID,
  "city" VARCHAR(120) NOT NULL,
  "state" VARCHAR(100) NOT NULL,
  "segment" VARCHAR(60) NOT NULL,
  "keyword" VARCHAR(120),
  "status" "ProspectingSearchStatus" NOT NULL DEFAULT 'RUNNING',
  "resultCount" INTEGER NOT NULL DEFAULT 0,
  "enrichmentCount" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "completedAt" TIMESTAMPTZ(3),
  CONSTRAINT "ProspectingSearch_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ProspectingBusiness" (
  "id" UUID NOT NULL,
  "osmId" VARCHAR(50) NOT NULL,
  "source" VARCHAR(40) NOT NULL DEFAULT 'OpenStreetMap',
  "osmUrl" VARCHAR(300) NOT NULL,
  "name" VARCHAR(180) NOT NULL,
  "category" VARCHAR(120),
  "address" TEXT,
  "neighborhood" VARCHAR(120),
  "city" VARCHAR(120),
  "state" VARCHAR(100),
  "postalCode" VARCHAR(20),
  "latitude" DOUBLE PRECISION,
  "longitude" DOUBLE PRECISION,
  "phone" VARCHAR(80),
  "whatsapp" VARCHAR(120),
  "website" VARCHAR(500),
  "email" VARCHAR(254),
  "socialLinks" JSONB,
  "cnpj" VARCHAR(14),
  "cnpjData" JSONB,
  "cnpjSource" VARCHAR(40),
  "enrichedAt" TIMESTAMPTZ(3),
  "firstSeenAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "lastSeenAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ProspectingBusiness_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ProspectingSearchItem" (
  "searchId" UUID NOT NULL,
  "businessId" UUID NOT NULL,
  "position" INTEGER NOT NULL,
  CONSTRAINT "ProspectingSearchItem_pkey" PRIMARY KEY ("searchId", "businessId")
);

ALTER TABLE "Lead" ADD COLUMN "cnpj" VARCHAR(14);
ALTER TABLE "Lead" ADD COLUMN "prospectingBusinessId" UUID;
CREATE UNIQUE INDEX "Lead_cnpj_key" ON "Lead"("cnpj");
CREATE UNIQUE INDEX "Lead_prospectingBusinessId_key" ON "Lead"("prospectingBusinessId");
CREATE UNIQUE INDEX "ProspectingBusiness_osmId_key" ON "ProspectingBusiness"("osmId");
CREATE INDEX "ProspectingBusiness_cnpj_idx" ON "ProspectingBusiness"("cnpj");
CREATE INDEX "ProspectingBusiness_city_state_category_idx" ON "ProspectingBusiness"("city", "state", "category");
CREATE INDEX "ProspectingSearch_userId_createdAt_idx" ON "ProspectingSearch"("userId", "createdAt");
CREATE INDEX "ProspectingSearchItem_businessId_idx" ON "ProspectingSearchItem"("businessId");
CREATE UNIQUE INDEX "ProspectingSearchItem_searchId_position_key" ON "ProspectingSearchItem"("searchId", "position");
CREATE UNIQUE INDEX "ProspectingSearch_runningUserId_key" ON "ProspectingSearch"("runningUserId");

ALTER TABLE "ProspectingSearch" ADD CONSTRAINT "ProspectingSearch_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ProspectingSearchItem" ADD CONSTRAINT "ProspectingSearchItem_searchId_fkey" FOREIGN KEY ("searchId") REFERENCES "ProspectingSearch"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ProspectingSearchItem" ADD CONSTRAINT "ProspectingSearchItem_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "ProspectingBusiness"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Lead" ADD CONSTRAINT "Lead_prospectingBusinessId_fkey" FOREIGN KEY ("prospectingBusinessId") REFERENCES "ProspectingBusiness"("id") ON DELETE SET NULL ON UPDATE CASCADE;
