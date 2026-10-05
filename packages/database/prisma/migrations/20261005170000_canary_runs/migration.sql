-- CreateTable
CREATE TABLE "CanaryRun" (
    "id" TEXT NOT NULL,
    "provider" "Provider" NOT NULL,
    "ok" BOOLEAN NOT NULL,
    "status" TEXT NOT NULL,
    "offers" INTEGER NOT NULL,
    "minPrice" DECIMAL(10,2),
    "durationMs" INTEGER NOT NULL,
    "problems" JSONB NOT NULL DEFAULT '[]',
    "ranAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CanaryRun_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CanaryRun_provider_ranAt_idx" ON "CanaryRun"("provider", "ranAt");

