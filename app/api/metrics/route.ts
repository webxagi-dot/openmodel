import { getCurrentUser, hasPermission } from "@/lib/auth";
import {
  createNoStoreJsonResponse,
  createNoStoreResponse,
  createPrivateJsonResponse,
  createPrivateResponse
} from "@/lib/http-responses";
import { logApiRequest, logEvent } from "@/lib/logger";
import { getMetricsSnapshot, recordApiRequestMetric, renderPrometheusMetrics } from "@/lib/metrics";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const method = request.method;
  const startedAt = Date.now();
  const requestId = request.headers.get("x-request-id")?.trim() || undefined;
  const isPublicReadEnabled = process.env.METRICS_PUBLIC_READ === "true";
  const user = isPublicReadEnabled ? null : await getCurrentUser();

  if (!isPublicReadEnabled && (!user || !hasPermission(user, "metrics.read"))) {
    const status = user ? 403 : 401;
    const durationMs = Date.now() - startedAt;

    logEvent("warn", "metrics.scrape.denied", {
      requestId,
      actorId: user?.id,
      durationMs
    });
    recordApiRequestMetric({
      route: "/api/metrics",
      method,
      status,
      durationMs
    });
    logApiRequest({
      route: "/api/metrics",
      method,
      status,
      durationMs,
      requestId,
      actorId: user?.id,
      result: "unauthorized"
    });

    return createPrivateJsonResponse(request, { error: "Unauthorized" }, { status });
  }

  const format = new URL(request.url).searchParams.get("format")?.trim().toLowerCase();
  const durationMs = Date.now() - startedAt;

  if (format === "json") {
    logEvent("info", "metrics.scrape.completed", {
      requestId,
      actorId: user?.id,
      format: "json",
      durationMs,
      publicRead: isPublicReadEnabled
    });
    recordApiRequestMetric({
      route: "/api/metrics",
      method,
      status: 200,
      durationMs
    });
    logApiRequest({
      route: "/api/metrics",
      method,
      status: 200,
      durationMs,
      requestId,
      actorId: user?.id,
      result: "json"
    });

    return isPublicReadEnabled
      ? createNoStoreJsonResponse(request, getMetricsSnapshot())
      : createPrivateJsonResponse(request, getMetricsSnapshot());
  }

  const body = renderPrometheusMetrics();

  logEvent("info", "metrics.scrape.completed", {
    requestId,
    actorId: user?.id,
    format: "prometheus",
    durationMs,
    publicRead: isPublicReadEnabled
  });
  recordApiRequestMetric({
    route: "/api/metrics",
    method,
    status: 200,
    durationMs
  });
  logApiRequest({
    route: "/api/metrics",
    method,
    status: 200,
    durationMs,
    requestId,
    actorId: user?.id,
    result: "prometheus"
  });

  const init = {
    headers: {
      "Content-Type": "text/plain; version=0.0.4; charset=utf-8"
    }
  };

  return isPublicReadEnabled
    ? createNoStoreResponse(request, body, init)
    : createPrivateResponse(request, body, init);
}

export async function HEAD(request: Request) {
  return GET(request);
}
