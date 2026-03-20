ALTER TABLE "Collection" ADD COLUMN "featuredAt" DATETIME;

UPDATE "Collection"
SET "featuredAt" = "updatedAt"
WHERE "isFeatured" = 1 AND "featuredAt" IS NULL;

CREATE INDEX "Collection_isFeatured_featuredAt_updatedAt_idx"
ON "Collection"("isFeatured", "featuredAt", "updatedAt");
