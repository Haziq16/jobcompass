-- Saved Discover searches (Phase 4.8). Private per account via "workspaceId",
-- like every other private table; nothing existing is changed.
CREATE TABLE "SavedSearch" (
  "id" TEXT NOT NULL,
  "workspaceId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "query" TEXT NOT NULL,
  "lastViewedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "SavedSearch_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "SavedSearch_workspaceId_updatedAt_idx" ON "SavedSearch"("workspaceId", "updatedAt");
