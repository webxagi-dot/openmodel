import {
  buildExportManifest,
  buildTarBundleExport,
  createBinaryExportResponse,
  createTextExportResponse,
  materializeTextExport
} from "@/lib/export-artifacts";
import { isRequestFresh } from "@/lib/http-cache";
import { createMethodAwareJsonResponse } from "@/lib/http-responses";
import { logApiRequest } from "@/lib/logger";
import { recordApiRequestMetric } from "@/lib/metrics";
import {
  buildAuditExportPayload,
  getAuditExportedAt,
  getAuditExportFileStem,
  renderAuditExportMarkdown
} from "@/lib/report-exports";
import { getPublishedReportById } from "@/lib/reports";

function getRequestedFormat(request: Request) {
  const format = new URL(request.url).searchParams.get("format")?.trim().toLowerCase() || "json";

  if (format === "markdown") {
    return "markdown";
  }

  if (format === "manifest") {
    return "manifest";
  }

  if (format === "bundle") {
    return "bundle";
  }

  return "json";
}

async function handleRequest(
  request: Request,
  { params }: { params: { id: string } }
) {
  const startedAt = Date.now();
  const method = request.method || "GET";
  const headOnly = method === "HEAD";
  const requestId = request.headers.get("x-request-id")?.trim() || undefined;
  const report = await getPublishedReportById(params.id);

  if (!report) {
    const durationMs = Date.now() - startedAt;

    recordApiRequestMetric({
      route: "/api/reports/[id]/export",
      method,
      status: 404,
      durationMs
    });
    logApiRequest({
      route: "/api/reports/[id]/export",
      method,
      status: 404,
      durationMs,
      requestId,
      result: "not_found"
    });
    return createMethodAwareJsonResponse(request, { error: "Report not found" }, { status: 404 });
  }

  const format = getRequestedFormat(request);
  const exportedAt = getAuditExportedAt(report);
  const fileStem = getAuditExportFileStem(report);
  const jsonArtifact = materializeTextExport(fileStem, {
    format: "json",
    extension: "json",
    mediaType: "application/json; charset=utf-8",
    body: JSON.stringify(buildAuditExportPayload(report, { exportedAt }), null, 2)
  });
  const markdownArtifact = materializeTextExport(fileStem, {
    format: "markdown",
    extension: "md",
    mediaType: "text/markdown; charset=utf-8",
    body: renderAuditExportMarkdown(report, { exportedAt })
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
          type: "published_report_export",
          reportId: report.id,
          slug: report.slug,
          releaseType: report.releaseType,
          organizationSlug: report.organization.slug
        },
        artifacts: [jsonArtifact, markdownArtifact],
        metadata: {
          releaseName: report.releaseName,
          status: report.status,
          reportVisibility: report.reportVisibility
        }
      }),
      null,
      2
    )
  });
  const bundleArtifact = buildTarBundleExport(fileStem, [jsonArtifact, markdownArtifact, manifestArtifact]);
  const selectedArtifact =
    format === "markdown" ? markdownArtifact : format === "manifest" ? manifestArtifact : format === "bundle" ? bundleArtifact : jsonArtifact;
  const notModified = isRequestFresh(request, selectedArtifact.etag);
  const status = notModified ? 304 : 200;
  const durationMs = Date.now() - startedAt;

  recordApiRequestMetric({
    route: "/api/reports/[id]/export",
    method,
    status,
    durationMs
  });
  logApiRequest({
    route: "/api/reports/[id]/export",
    method,
    status,
    durationMs,
    requestId,
    result: notModified ? `${format}_not_modified` : headOnly ? `${format}_head` : format
  });

  if (format === "markdown") {
    return createTextExportResponse(markdownArtifact, { notModified, headOnly });
  }

  if (format === "manifest") {
    return createTextExportResponse(manifestArtifact, { notModified, headOnly });
  }

  if (format === "bundle") {
    return createBinaryExportResponse(bundleArtifact, { notModified, headOnly });
  }

  return createTextExportResponse(jsonArtifact, { notModified, headOnly });
}

export async function GET(
  request: Request,
  context: { params: { id: string } }
) {
  return handleRequest(request, context);
}

export async function HEAD(
  request: Request,
  context: { params: { id: string } }
) {
  return handleRequest(request, context);
}
