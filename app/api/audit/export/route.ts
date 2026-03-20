import { getAuditEventSummary, listAuditEvents } from "@/lib/audit";
import {
  buildAuditTrailExportPayload,
  getAuditTrailExportFileStem,
  getAuditTrailExportedAt,
  renderAuditTrailMarkdown,
  renderAuditTrailNdjson
} from "@/lib/audit-exports";
import { getCurrentUser } from "@/lib/auth";
import {
  buildExportManifest,
  buildTarBundleExport,
  createBinaryExportResponse,
  createTextExportResponse,
  materializeTextExport
} from "@/lib/export-artifacts";
import { isRequestFresh } from "@/lib/http-cache";
import { createMethodAwareJsonResponse } from "@/lib/http-responses";
import { logApiRequest, logEvent } from "@/lib/logger";
import { recordApiRequestMetric } from "@/lib/metrics";

function parseLimit(value: string | null) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function getRequestedFormat(request: Request) {
  const format = new URL(request.url).searchParams.get("format")?.trim().toLowerCase() || "json";

  if (format === "markdown") {
    return "markdown";
  }

  if (format === "ndjson") {
    return "ndjson";
  }

  if (format === "manifest") {
    return "manifest";
  }

  if (format === "bundle") {
    return "bundle";
  }

  return "json";
}

async function handleRequest(request: Request) {
  const startedAt = Date.now();
  const method = request.method || "GET";
  const headOnly = method === "HEAD";
  const requestId = request.headers.get("x-request-id")?.trim() || undefined;
  const user = await getCurrentUser();

  if (!user || user.role !== "reviewer") {
    const status = user ? 403 : 401;
    const durationMs = Date.now() - startedAt;

    recordApiRequestMetric({
      route: "/api/audit/export",
      method,
      status,
      durationMs
    });
    logApiRequest({
      route: "/api/audit/export",
      method,
      status,
      durationMs,
      requestId,
      actorId: user?.id,
      result: "unauthorized"
    });
    return createMethodAwareJsonResponse(request, { error: "Unauthorized" }, { status });
  }

  const { searchParams } = new URL(request.url);
  const filters = {
    limit: parseLimit(searchParams.get("limit")) ?? 500,
    category: searchParams.get("category")?.trim() || undefined,
    action: searchParams.get("action")?.trim() || undefined,
    requestId: searchParams.get("requestId")?.trim() || undefined
  };
  const format = getRequestedFormat(request);

  const [summary, events] = await Promise.all([
    getAuditEventSummary(24),
    listAuditEvents({
      limit: filters.limit,
      category: filters.category,
      action: filters.action,
      requestId: filters.requestId,
      maxLimit: 1000
    })
  ]);

  const exportedAt = getAuditTrailExportedAt(events);
  const fileStem = getAuditTrailExportFileStem(filters);
  const jsonArtifact = materializeTextExport(fileStem, {
    format: "json",
    extension: "json",
    mediaType: "application/json; charset=utf-8",
    body: JSON.stringify(buildAuditTrailExportPayload({ events, summary, filters, exportedAt }), null, 2)
  });
  const markdownArtifact = materializeTextExport(fileStem, {
    format: "markdown",
    extension: "md",
    mediaType: "text/markdown; charset=utf-8",
    body: renderAuditTrailMarkdown({ events, summary, filters, exportedAt })
  });
  const ndjsonArtifact = materializeTextExport(fileStem, {
    format: "ndjson",
    extension: "ndjson",
    mediaType: "application/x-ndjson; charset=utf-8",
    body: renderAuditTrailNdjson({ events, summary, filters, exportedAt })
  });
  const manifestArtifact = materializeTextExport(fileStem, {
    format: "manifest",
    extension: "manifest.json",
    mediaType: "application/json; charset=utf-8",
    body: JSON.stringify(
      buildExportManifest({
        exportedAt,
        fileStem,
        source: {
          type: "audit_trail_export",
          actorId: user.id
        },
        artifacts: [jsonArtifact, markdownArtifact, ndjsonArtifact],
        metadata: {
          filters,
          eventCount: events.length,
          activityWindowSummary: summary
        }
      }),
      null,
      2
    )
  });
  const bundleArtifact = buildTarBundleExport(fileStem, [
    jsonArtifact,
    markdownArtifact,
    ndjsonArtifact,
    manifestArtifact
  ]);
  const selectedArtifact =
    format === "markdown"
      ? markdownArtifact
      : format === "ndjson"
        ? ndjsonArtifact
        : format === "manifest"
          ? manifestArtifact
          : format === "bundle"
            ? bundleArtifact
            : jsonArtifact;
  const notModified = isRequestFresh(request, selectedArtifact.etag);
  const status = notModified ? 304 : 200;
  const durationMs = Date.now() - startedAt;

  logEvent("info", "audit.export.completed", {
    requestId,
    actorId: user.id,
    format,
    filters,
    eventCount: events.length,
    durationMs,
    status,
    notModified,
    method
  });
  recordApiRequestMetric({
    route: "/api/audit/export",
    method,
    status,
    durationMs
  });
  logApiRequest({
    route: "/api/audit/export",
    method,
    status,
    durationMs,
    requestId,
    actorId: user.id,
    result: notModified ? `${format}_not_modified` : headOnly ? `${format}_head` : format
  });

  if (format === "markdown") {
    return createTextExportResponse(markdownArtifact, { notModified, headOnly });
  }

  if (format === "ndjson") {
    return createTextExportResponse(ndjsonArtifact, { notModified, headOnly });
  }

  if (format === "manifest") {
    return createTextExportResponse(manifestArtifact, { notModified, headOnly });
  }

  if (format === "bundle") {
    return createBinaryExportResponse(bundleArtifact, { notModified, headOnly });
  }

  return createTextExportResponse(jsonArtifact, { notModified, headOnly });
}

export async function GET(request: Request) {
  return handleRequest(request);
}

export async function HEAD(request: Request) {
  return handleRequest(request);
}
