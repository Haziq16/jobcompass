-- CreateTable
CREATE TABLE "CompanyContact" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "role" TEXT,
    "profileUrl" TEXT,
    "email" TEXT,
    "emailStatus" TEXT,
    "sourceUrl" TEXT NOT NULL,
    "checkedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CompanyContact_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Outreach" (
    "workspaceId" TEXT NOT NULL,
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "contactId" TEXT NOT NULL DEFAULT '',
    "state" TEXT NOT NULL DEFAULT 'Discovered',
    "notes" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Outreach_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OutreachEvent" (
    "workspaceId" TEXT NOT NULL,
    "id" TEXT NOT NULL,
    "outreachId" TEXT NOT NULL,
    "state" TEXT NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'status',
    "message" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OutreachEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OutreachDraft" (
    "workspaceId" TEXT NOT NULL,
    "id" TEXT NOT NULL,
    "outreachId" TEXT NOT NULL,
    "requestKey" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "state" TEXT NOT NULL DEFAULT 'pending',
    "error" TEXT,
    "subject" TEXT NOT NULL DEFAULT '',
    "content" TEXT NOT NULL DEFAULT '',
    "citations" JSONB NOT NULL DEFAULT '[]',
    "revision" INTEGER NOT NULL DEFAULT 1,
    "decision" TEXT,
    "approvedHash" TEXT,
    "approvedAt" TIMESTAMP(3),
    "provider" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "inputTokens" INTEGER,
    "outputTokens" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OutreachDraft_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CompanyContact_companyId_idx" ON "CompanyContact"("companyId");

-- CreateIndex
CREATE UNIQUE INDEX "CompanyContact_companyId_name_sourceUrl_key" ON "CompanyContact"("companyId", "name", "sourceUrl");

-- CreateIndex
CREATE INDEX "Outreach_workspaceId_updatedAt_idx" ON "Outreach"("workspaceId", "updatedAt");

-- CreateIndex
CREATE UNIQUE INDEX "Outreach_workspaceId_companyId_contactId_key" ON "Outreach"("workspaceId", "companyId", "contactId");

-- CreateIndex
CREATE INDEX "OutreachEvent_workspaceId_outreachId_idx" ON "OutreachEvent"("workspaceId", "outreachId");

-- CreateIndex
CREATE INDEX "OutreachDraft_workspaceId_outreachId_createdAt_idx" ON "OutreachDraft"("workspaceId", "outreachId", "createdAt");

-- CreateIndex
CREATE INDEX "OutreachDraft_workspaceId_state_createdAt_idx" ON "OutreachDraft"("workspaceId", "state", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "OutreachDraft_workspaceId_requestKey_key" ON "OutreachDraft"("workspaceId", "requestKey");

