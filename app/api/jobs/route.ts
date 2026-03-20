import { NextResponse } from "next/server";

import { getCurrentUser, hasPermission } from "@/lib/auth";
import { createPrivateJsonResponse } from "@/lib/http-responses";
import { enqueueBackgroundJob, listBackgroundJobs } from "@/lib/jobs";
import { logApiRequest, logEvent } from "@/lib/logger";
import { recordApiRequestMetric } from "@/lib/metrics";
import { enforceTrustedWriteRequest } from "@/lib/request-security";
import { backgroundJobCreateSchema } from "@/lib/validation";

export async function GET(request: Request) {
  const method = request.method;
  const startedAt = Date.now();
  const requestId = request.headers.get("x-request-id")?.trim() || undefined;
  const user = await getCurrentUser();

  if (!user || !hasPermission(user, "job.read")) {
    const status = user ? 403 : 401;
    const durationMs = Date.now() - startedAt;

    recordApiRequestMetric({
      route: "/api/jobs",
      method,
      status,
      durationMs
    });
    logApiRequest({
      route: "/api/jobs",
      method,
      status,
      durationMs,
      requestId,
      actorId: user?.id,
      result: "unauthorized"
    });
    return createPrivateJsonResponse(request, { error: "Unauthorized" }, { status });
  }

  const { searchParams } = new URL(request.url);
  const organizationSlug = searchParams.get("organizationSlug") || undefined;
  const jobs = await listBackgroundJobs(organizationSlug);
  const durationMs = Date.now() - startedAt;

  recordApiRequestMetric({
    route: "/api/jobs",
    method,
    status: 200,
    durationMs
  });
  logApiRequest({
    route: "/api/jobs",
    method,
    status: 200,
    durationMs,
    requestId,
    actorId: user.id,
    organizationId: user.organization?.id,
    result: organizationSlug ? "filtered" : "all"
  });

  return createPrivateJsonResponse(request, { jobs });
}

export async function HEAD(request: Request) {
  return GET(request);
}

export async function POST(request: Request) {
  const startedAt = Date.now();
  const requestId = request.headers.get("x-request-id")?.trim() || undefined;
  const trustedWriteResponse = await enforceTrustedWriteRequest(request);

  if (trustedWriteResponse) {
    return trustedWriteResponse;
  }

  const user = await getCurrentUser();

  if (!user || !hasPermission(user, "job.enqueue")) {
    const status = user ? 403 : 401;
    const durationMs = Date.now() - startedAt;

    recordApiRequestMetric({
      route: "/api/jobs",
      method: "POST",
      status,
      durationMs
    });
    logApiRequest({
      route: "/api/jobs",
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
    const body = await request.json();
    const parsed = backgroundJobCreateSchema.parse(body);
    const job = await enqueueBackgroundJob({
      createdById: user.id,
      jobType: parsed.jobType,
      organizationSlug: parsed.organizationSlug
    });
    const durationMs = Date.now() - startedAt;

    logEvent("info", "background_job.enqueued", {
      requestId,
      actorId: user.id,
      organizationId: job.organization?.id,
      jobId: job.id,
      jobType: job.jobType,
      scopeLabel: job.scopeLabel,
      durationMs
    });
    recordApiRequestMetric({
      route: "/api/jobs",
      method: "POST",
      status: 201,
      durationMs
    });
    logApiRequest({
      route: "/api/jobs",
      method: "POST",
      status: 201,
      durationMs,
      requestId,
      actorId: user.id,
      organizationId: job.organization?.id,
      result: job.jobType
    });

    return NextResponse.json({ job }, { status: 201 });
  } catch (error) {
    const durationMs = Date.now() - startedAt;

    logEvent("warn", "background_job.enqueue_failed", {
      requestId,
      actorId: user.id,
      error,
      durationMs
    });
    recordApiRequestMetric({
      route: "/api/jobs",
      method: "POST",
      status: 400,
      durationMs
    });
    logApiRequest({
      route: "/api/jobs",
      method: "POST",
      status: 400,
      durationMs,
      requestId,
      actorId: user.id,
      result: "enqueue_failed",
      error: error instanceof Error ? error.message : "Unable to enqueue job"
    });

    if (error instanceof Error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ error: "Unable to enqueue job" }, { status: 400 });
  }
}
