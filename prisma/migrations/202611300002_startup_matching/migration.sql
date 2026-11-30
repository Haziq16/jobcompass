-- Phase 12: private startup profile, matches and decisions (per account). New tables only.
-- CreateTable
CREATE TABLE "StartupProfile" (
    "workspaceId" TEXT NOT NULL,
    "values" JSONB NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StartupProfile_pkey" PRIMARY KEY ("workspaceId")
);

-- CreateTable
CREATE TABLE "CompanyMatch" (
    "workspaceId" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "score" INTEGER NOT NULL,
    "kind" TEXT NOT NULL,
    "details" JSONB NOT NULL,
    "inputHash" TEXT NOT NULL,
    "computedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CompanyMatch_pkey" PRIMARY KEY ("workspaceId","companyId")
);

-- CreateTable
CREATE TABLE "CompanyDecision" (
    "workspaceId" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "state" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CompanyDecision_pkey" PRIMARY KEY ("workspaceId","companyId")
);

-- CreateIndex
CREATE INDEX "CompanyMatch_workspaceId_score_idx" ON "CompanyMatch"("workspaceId", "score");

-- CreateIndex
CREATE INDEX "CompanyDecision_workspaceId_state_idx" ON "CompanyDecision"("workspaceId", "state");

