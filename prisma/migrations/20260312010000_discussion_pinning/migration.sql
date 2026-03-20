ALTER TABLE "DiscussionThread" ADD COLUMN "isPinned" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "DiscussionThread" ADD COLUMN "pinnedAt" DATETIME;
CREATE INDEX "DiscussionThread_isPinned_pinnedAt_updatedAt_idx" ON "DiscussionThread"("isPinned", "pinnedAt", "updatedAt");
