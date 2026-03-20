import { countAuditEvents, getAuditEventSummary, listAuditEvents } from "@/lib/audit";
import { getCurrentUser } from "@/lib/auth";
import { createPrivateJsonResponse } from "@/lib/http-responses";
import { logApiRequest } from "@/lib/logger";
import { recordApiRequestMetric } from "@/lib/metrics";

function parsePositiveInt(value: string | null, fallback: number, max: number) {
  const parsed = Number(value);

  if (!Number.isFinite(parsed)) {
    return fallback;
  }

  return Math.max(1, Math.min(max, Math.floor(parsed)));
}

export async function GET(request: Request) {
  const method = request.method;
  const startedAt = Date.now();
  const requestId = request.headers.get("x-request-id")?.trim() || undefined;
  const user = await getCurrentUser();

  if (!user || user.role !== "reviewer") {
    const status = user ? 403 : 401;
    const durationMs = Date.now() - startedAt;

    recordApiRequestMetric({
      route: "/api/audit",
      method,
      status,
      durationMs
    });
    logApiRequest({
      route: "/api/audit",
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
  const page = parsePositiveInt(searchParams.get("page"), 1, 10000);
  const pageSize = parsePositiveInt(searchParams.get("pageSize"), 50, 100);
  const category = searchParams.get("category")?.trim() || undefined;
  const action = searchParams.get("action")?.trim() || undefined;
  const requestIdFilter = searchParams.get("requestId")?.trim() || undefined;
  const skip = (page - 1) * pageSize;

  const [summary, total, events] = await Promise.all([
    getAuditEventSummary(24),
    countAuditEvents({ category, action, requestId: requestIdFilter }),
    listAuditEvents({
      limit: pageSize,
      skip,
      category,
      action,
      requestId: requestIdFilter,
      maxLimit: 100
    })
  ]);
  const durationMs = Date.now() - startedAt;
  const pageCount = Math.max(1, Math.ceil(total / pageSize));

  recordApiRequestMetric({
    route: "/api/audit",
    method,
    status: 200,
    durationMs
  });
  logApiRequest({
    route: "/api/audit",
    method,
    status: 200,
    durationMs,
    requestId,
    actorId: user.id,
    result: requestIdFilter || action || category || "all"
  });

  return createPrivateJsonResponse(request, {
    summary,
    events,
    pagination: {
      page,
      pageSize,
      total,
      pageCount,
      hasPreviousPage: page > 1,
      hasNextPage: page < pageCount
    }
  });
}

export async function HEAD(request: Request) {
  return GET(request);
}
