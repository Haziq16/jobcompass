-- Listing facts for search filters (Phase 4.1). All columns are nullable or
-- defaulted, so this is additive and needs no table rewrite. Rows are filled
-- by the catalogue refresh and by scripts/backfill-catalog-facets.ts in small
-- batches; "facetsVersion" lets a newer extractor recompute older rows.
ALTER TABLE "CatalogJob"
  ADD COLUMN "experienceLevel" TEXT,
  ADD COLUMN "yearsMin" INTEGER,
  ADD COLUMN "yearsMax" INTEGER,
  ADD COLUMN "workplace" TEXT,
  ADD COLUMN "remoteRegion" TEXT,
  ADD COLUMN "salaryMin" DOUBLE PRECISION,
  ADD COLUMN "salaryMax" DOUBLE PRECISION,
  ADD COLUMN "salaryCurrency" TEXT,
  ADD COLUMN "salaryPeriod" TEXT,
  ADD COLUMN "sponsorship" TEXT,
  ADD COLUMN "sponsorshipEvidence" TEXT,
  ADD COLUMN "languages" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN "education" TEXT,
  ADD COLUMN "jobFunction" TEXT,
  ADD COLUMN "facetsVersion" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "facetsHash" TEXT;
