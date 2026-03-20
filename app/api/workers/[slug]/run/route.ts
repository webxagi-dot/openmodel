import { NextResponse } from "next/server";

import { getCurrentUser, hasPermission } from "@/lib/auth";
import { enforceTrustedWriteRequest } from "@/lib/request-security";
import { logApiRequest, logEvent } from "@/lib/logger";
import { recordApiRequestMetric, recordQueueRunMetric, recordWorkerMetric } from "@/lib/metrics";
import { workerRunSchema } from "@/lib/validation";
import { runWorkerTick } from "@/lib/workers";

export async function POST(
  request: Request,
  { params }: { params: { slug: string } }
) {
  const startedAt = Date.now();
  const requestId = request.headers.get("x-request-id")?.trim() || undefined;
  const trustedWriteResponse = await enforceTrustedWriteRequest(request);

  if (trustedWriteResponse) {
    return trustedWriteResponse;
  }

  const user = await getCurrentUser();

  if (!user || !hasPermission(user, "job.run")) {
    const status = user ? 403 : 401;
    const durationMs = Date.now() - startedAt;

    recordWorkerMetric({ action: "run", status: "failed" });
    recordApiRequestMetric({
      route: "/api/workers/[slug]/run",
      method: "POST",
      status,
      durationMs
    });
    logApiRequest({
      route: "/api/workers/[slug]/run",
      method: "POST",
      status,
      durationMs,
      requestId,
      actorId: user?.id,
      result: "unauthorized"
    });
    return NextResponse.json({ error: "Unauthorized" }, { status });
  }

  try {
    const body = await request.json().catch(() => ({}));
    const parsed = workerRunSchema.parse(body);
    const result = await runWorkerTick({
      slug: params.slug,
      actorId: user.id,
      limit: parsed.limit
    });
    const durationMs = Date.now() - startedAt;

    recordWorkerMetric({ action: "run", status: "succeeded" });
    recordQueueRunMetric({
      scope: result.summary.scopeLabel,
      scanned: result.summary.scanned,
      succeeded: result.summary.succeeded,
      failed: result.summary.failed
    });
    logEvent("info", "worker.run_completed", {
      requestId,
      actorId: user.id,
      organizationId: result.worker.organization?.id,
      workerSlug: result.worker.slug,
      workerLabel: result.worker.label,
      summary: result.summary,
      durationMs
    });
    recordApiRequestMetric({
      route: "/api/workers/[slug]/run",
      method: "POST",
      status: 200,
      durationMs
    });
    logApiRequest({
      route: "/api/workers/[slug]/run",
      method: "POST",
      status: 200,
      durationMs,
      requestId,
      actorId: user.id,
      organizationId: result.worker.organization?.id,
      result: result.worker.slug
    });

    return NextResponse.json(result);
  } catch (error) {
    const durationMs = Date.now() - startedAt;
    const status = error instanceof Error && error.message.includes("already running") ? 409 : 400;

    recordWorkerMetric({ action: "run", status: "failed" });
    logEvent(status === 409 ? "info" : "warn", "worker.run_failed", {
      requestId,
      actorId: user.id,
      workerSlug: params.slug,
      error,
      durationMs,
      status
    });
    recordApiRequestMetric({
      route: "/api/workers/[slug]/run",
      method: "POST",
      status,
      durationMs
    });
    logApiRequest({
      route: "/api/workers/[slug]/run",
      method: "POST",
      status,
      durationMs,
      requestId,
      actorId: user.id,
      result: "worker_run_failed",
      error: error instanceof Error ? error.message : "Unable to run worker"
    });

    if (error instanceof Error) {
      return NextResponse.json({ error: error.message }, { status });
    }

    return NextResponse.json({ error: "Unable to run worker" }, { status });
  }
}
