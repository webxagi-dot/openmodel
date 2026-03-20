import { NextResponse } from "next/server";

import { getAuditRequestContext, recordAuditEventSafely } from "@/lib/audit";
import { getCurrentUser, hasPermission } from "@/lib/auth";
import { runQueuedJobs } from "@/lib/jobs";
import { logApiRequest, logEvent } from "@/lib/logger";
import { recordApiRequestMetric, recordQueueRunMetric } from "@/lib/metrics";
import { enforceTrustedWriteRequest } from "@/lib/request-security";
import { backgroundJobRunSchema } from "@/lib/validation";

export async function POST(request: Request) {
  const startedAt = Date.now();
  const trustedWriteResponse = await enforceTrustedWriteRequest(request);

  if (trustedWriteResponse) {
    return trustedWriteResponse;
  }

  const user = await getCurrentUser();
  const auditContext = getAuditRequestContext(request);

  if (!user || !hasPermission(user, "job.run")) {
    const status = user ? 403 : 401;
    const durationMs = Date.now() - startedAt;

    recordApiRequestMetric({
      route: "/api/jobs/run",
      method: "POST",
      status,
      durationMs
    });
    logApiRequest({
      route: "/api/jobs/run",
      method: "POST",
      status,
      durationMs,
      requestId: auditContext.requestId,
      actorId: user?.id,
      result: "unauthorized"
    });
    return NextResponse.json({ error: "Unauthorized" }, { status });
  }

  try {
    const body = await request.json().catch(() => ({}));
    const parsed = backgroundJobRunSchema.parse(body);
    const summary = await runQueuedJobs({
      actorId: user.id,
      limit: parsed.limit,
      scope: parsed.scope,
      organizationSlug: parsed.organizationSlug
    });
    const durationMs = Date.now() - startedAt;

    recordQueueRunMetric({
      scope: parsed.scope,
      scanned: summary.scanned,
      succeeded: summary.succeeded,
      failed: summary.failed
    });

    await recordAuditEventSafely({
      action: "ops.jobs_run_triggered",
      category: "ops",
      summary: `${user.email} ran queued jobs.`,
      actorId: user.id,
      organizationId: user.organization?.id,
      targetType: "job_queue",
      targetLabel: summary.scopeLabel,
      ...auditContext,
      metadata: {
        ...summary,
        scope: parsed.scope,
        organizationSlug: parsed.organizationSlug
      }
    });

    logEvent("info", "background_job.queue_run_completed", {
      requestId: auditContext.requestId,
      actorId: user.id,
      organizationId: user.organization?.id,
      scope: parsed.scope,
      organizationSlug: parsed.organizationSlug,
      summary,
      durationMs
    });
    recordApiRequestMetric({
      route: "/api/jobs/run",
      method: "POST",
      status: 200,
      durationMs
    });
    logApiRequest({
      route: "/api/jobs/run",
      method: "POST",
      status: 200,
      durationMs,
      requestId: auditContext.requestId,
      actorId: user.id,
      organizationId: user.organization?.id,
      result: parsed.scope
    });

    return NextResponse.json({ summary });
  } catch (error) {
    const durationMs = Date.now() - startedAt;

    logEvent("warn", "background_job.queue_run_failed", {
      requestId: auditContext.requestId,
      actorId: user.id,
      organizationId: user.organization?.id,
      error,
      durationMs
    });
    recordApiRequestMetric({
      route: "/api/jobs/run",
      method: "POST",
      status: 400,
      durationMs
    });
    logApiRequest({
      route: "/api/jobs/run",
      method: "POST",
      status: 400,
      durationMs,
      requestId: auditContext.requestId,
      actorId: user.id,
      organizationId: user.organization?.id,
      result: "queue_run_failed",
      error: error instanceof Error ? error.message : "Unable to run jobs"
    });

    if (error instanceof Error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ error: "Unable to run jobs" }, { status: 400 });
  }
}
