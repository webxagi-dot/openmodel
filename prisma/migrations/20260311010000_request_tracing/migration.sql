ALTER TABLE "AuditEvent" ADD COLUMN "requestId" TEXT;

CREATE INDEX "AuditEvent_requestId_createdAt_idx" ON "AuditEvent"("requestId", "createdAt");
