import { NextResponse } from "next/server";

import { getAuditRequestContext, recordAuditEventSafely } from "@/lib/audit";
import { getCurrentUser, hasPermission } from "@/lib/auth";
import {
  createDeploymentRun,
  getOrganizationDeploymentRunMetrics,
  listOrganizationDeploymentRuns
} from "@/lib/deployment-runs";
import { createPrivateJsonResponse } from "@/lib/http-responses";
import { logApiRequest, logEvent } from "@/lib/logger";
import { enforceTrustedWriteRequest } from "@/lib/request-security";
import { recordApiRequestMetric, recordDeploymentRunMetric } from "@/lib/metrics";
import { deploymentRunCreateSchema } from "@/lib/validation";

export async function GET(request: Request) {
  const method = request.method;
  const startedAt = Date.now();
  const requestId = request.headers.get("x-request-id")?.trim() || undefined;
  const user = await getCurrentUser();

  if (!user || !user.organization || !hasPermission(user, "workspace.manage", { organizationSlug: user.organization.slug })) {
    const status = user ? 403 : 401;
    const durationMs = Date.now() - startedAt;

    recordApiRequestMetric({
      route: "/api/deployments/runs",
      method,
      status,
      durationMs
    });
    logApiRequest({
      route: "/api/deployments/runs",
      method,
      status,
      durationMs,
      requestId,
      actorId: user?.id,
      result: "unauthorized"
    });
    return createPrivateJsonResponse(request, { error: "Unauthorized" }, { status });
  }

  const [runs, metrics] = await Promise.all([
    listOrganizationDeploymentRuns({
      organizationSlug: user.organization.slug,
      limit: 50
    }),
    getOrganizationDeploymentRunMetrics(user.organization.slug)
  ]);
  const durationMs = Date.now() - startedAt;

  recordApiRequestMetric({
    route: "/api/deployments/runs",
    method,
    status: 200,
    durationMs
  });
  logApiRequest({
    route: "/api/deployments/runs",
    method,
    status: 200,
    durationMs,
    requestId,
    actorId: user.id,
    organizationId: user.organization.id,
    result: "listed"
  });

  return createPrivateJsonResponse(request, { runs, metrics });
}

export async function HEAD(request: Request) {
  return GET(request);
}

export async function POST(request: Request) {
  const startedAt = Date.now();
  const user = await getCurrentUser();
  const auditContext = getAuditRequestContext(request);
  const trustedWriteResponse = await enforceTrustedWriteRequest(request);

  if (trustedWriteResponse) {
    return trustedWriteResponse;
  }

  if (!user || !user.organization || !hasPermission(user, "workspace.manage", { organizationSlug: user.organization.slug })) {
    const status = user ? 403 : 401;
    const durationMs = Date.now() - startedAt;

    recordApiRequestMetric({
      route: "/api/deployments/runs",
      method: "POST",
      status,
      durationMs
    });
    logApiRequest({
      route: "/api/deployments/runs",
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
    const body = await request.json();
    const parsed = deploymentRunCreateSchema.parse(body);
    const run = await createDeploymentRun({
      organizationSlug: user.organization.slug,
      actorId: user.id,
      payload: parsed
    });
    const durationMs = Date.now() - startedAt;

    recordDeploymentRunMetric({
      result: "queued",
      executeNow: parsed.executeNow
    });
    await recordAuditEventSafely({
      action: "ops.deployment_run_queued",
      category: "ops",
      summary: `${run.title} was queued for deployment.`,
      actorId: user.id,
      organizationId: user.organization.id,
      targetType: "deployment_run",
      targetId: run.id,
      targetLabel: run.title,
      ...auditContext,
      metadata: {
        modelSlug: parsed.modelSlug,
        skillSlug: parsed.skillSlug,
        destinationId: parsed.destinationId,
        executeNow: parsed.executeNow
      }
    });

    logEvent("info", "deployment_run.queued", {
      requestId: auditContext.requestId,
      actorId: user.id,
      organizationId: user.organization.id,
      deploymentRunId: run.id,
      title: run.title,
      executeNow: parsed.executeNow,
      destinationId: parsed.destinationId,
      durationMs
    });
    recordApiRequestMetric({
      route: "/api/deployments/runs",
      method: "POST",
      status: 201,
      durationMs
    });
    logApiRequest({
      route: "/api/deployments/runs",
      method: "POST",
      status: 201,
      durationMs,
      requestId: auditContext.requestId,
      actorId: user.id,
      organizationId: user.organization.id,
      result: parsed.executeNow ? "queued_and_start_requested" : "queued"
    });

    return NextResponse.json({ run }, { status: 201 });
  } catch (error) {
    const durationMs = Date.now() - startedAt;

    recordDeploymentRunMetric({
      result: "failed",
      executeNow: false
    });
    logEvent("warn", "deployment_run.queue_failed", {
      requestId: auditContext.requestId,
      actorId: user.id,
      organizationId: user.organization.id,
      error,
      durationMs
    });
    recordApiRequestMetric({
      route: "/api/deployments/runs",
      method: "POST",
      status: 400,
      durationMs
    });
    logApiRequest({
      route: "/api/deployments/runs",
      method: "POST",
      status: 400,
      durationMs,
      requestId: auditContext.requestId,
      actorId: user.id,
      organizationId: user.organization.id,
      result: "queue_failed",
      error: error instanceof Error ? error.message : "Unable to queue deployment run"
    });

    if (error instanceof Error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ error: "Unable to queue deployment run" }, { status: 400 });
  }
}
