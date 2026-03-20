import { NextResponse } from "next/server";

import { getCurrentUser, hasPermission } from "@/lib/auth";
import { enforceTrustedWriteRequest } from "@/lib/request-security";
import { logApiRequest, logEvent } from "@/lib/logger";
import { recordApiRequestMetric, recordWorkerMetric } from "@/lib/metrics";
import { workerHeartbeatSchema } from "@/lib/validation";
import { heartbeatWorker } from "@/lib/workers";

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

    recordWorkerMetric({ action: "heartbeat", status: "failed" });
    recordApiRequestMetric({
      route: "/api/workers/[slug]/heartbeat",
      method: "POST",
      status,
      durationMs
    });
    logApiRequest({
      route: "/api/workers/[slug]/heartbeat",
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
    const parsed = workerHeartbeatSchema.parse(body);
    const worker = await heartbeatWorker(params.slug, parsed.summary);
    const durationMs = Date.now() - startedAt;

    recordWorkerMetric({ action: "heartbeat", status: "succeeded" });
    logEvent("info", "worker.heartbeat_recorded", {
      requestId,
      actorId: user.id,
      organizationId: worker.organization?.id,
      workerSlug: worker.slug,
      summary: parsed.summary,
      durationMs
    });
    recordApiRequestMetric({
      route: "/api/workers/[slug]/heartbeat",
      method: "POST",
      status: 200,
      durationMs
    });
    logApiRequest({
      route: "/api/workers/[slug]/heartbeat",
      method: "POST",
      status: 200,
      durationMs,
      requestId,
      actorId: user.id,
      organizationId: worker.organization?.id,
      result: worker.slug
    });

    return NextResponse.json({ worker });
  } catch (error) {
    const durationMs = Date.now() - startedAt;

    recordWorkerMetric({ action: "heartbeat", status: "failed" });
    logEvent("warn", "worker.heartbeat_failed", {
      requestId,
      actorId: user.id,
      workerSlug: params.slug,
      error,
      durationMs
    });
    recordApiRequestMetric({
      route: "/api/workers/[slug]/heartbeat",
      method: "POST",
      status: 400,
      durationMs
    });
    logApiRequest({
      route: "/api/workers/[slug]/heartbeat",
      method: "POST",
      status: 400,
      durationMs,
      requestId,
      actorId: user.id,
      result: "heartbeat_failed",
      error: error instanceof Error ? error.message : "Unable to record worker heartbeat"
    });

    if (error instanceof Error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ error: "Unable to record worker heartbeat" }, { status: 400 });
  }
}
