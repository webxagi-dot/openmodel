import { getCurrentUser, getPermissionSnapshot } from "@/lib/auth";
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
import { getSubmissionById } from "@/lib/submissions";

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
  const user = await getCurrentUser();

  if (!user) {
    const durationMs = Date.now() - startedAt;

    recordApiRequestMetric({
      route: "/api/submissions/[id]/export",
      method,
      status: 401,
      durationMs
    });
    logApiRequest({
      route: "/api/submissions/[id]/export",
      method,
      status: 401,
      durationMs,
      requestId,
      result: "unauthorized"
    });
    return createMethodAwareJsonResponse(request, { error: "Unauthorized" }, { status: 401 });
  }

  const submission = await getSubmissionById(params.id);

  if (!submission) {
    const durationMs = Date.now() - startedAt;

    recordApiRequestMetric({
      route: "/api/submissions/[id]/export",
      method,
      status: 404,
      durationMs
    });
    logApiRequest({
      route: "/api/submissions/[id]/export",
      method,
      status: 404,
      durationMs,
      requestId,
      actorId: user.id,
      result: "not_found"
    });
    return createMethodAwareJsonResponse(request, { error: "Submission not found" }, { status: 404 });
  }

  const permissions = getPermissionSnapshot(user, submission.organization.slug);
  if (!permissions.canReadSubmission) {
    const durationMs = Date.now() - startedAt;

    recordApiRequestMetric({
      route: "/api/submissions/[id]/export",
      method,
      status: 403,
      durationMs
    });
    logApiRequest({
      route: "/api/submissions/[id]/export",
      method,
      status: 403,
      durationMs,
      requestId,
      actorId: user.id,
      organizationId: submission.organization.id,
      result: "forbidden"
    });
    return createMethodAwareJsonResponse(request, { error: "Unauthorized" }, { status: 403 });
  }

  const format = getRequestedFormat(request);
  const exportedAt = getAuditExportedAt(submission);
  const fileStem = getAuditExportFileStem(submission);
  const jsonArtifact = materializeTextExport(fileStem, {
    format: "json",
    extension: "json",
    mediaType: "application/json; charset=utf-8",
    body: JSON.stringify(buildAuditExportPayload(submission, { exportedAt }), null, 2)
  });
  const markdownArtifact = materializeTextExport(fileStem, {
    format: "markdown",
    extension: "md",
    mediaType: "text/markdown; charset=utf-8",
    body: renderAuditExportMarkdown(submission, { exportedAt })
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
          type: "submission_audit_export",
          submissionId: submission.id,
          slug: submission.slug,
          releaseType: submission.releaseType,
          organizationSlug: submission.organization.slug
        },
        artifacts: [jsonArtifact, markdownArtifact],
        metadata: {
          releaseName: submission.releaseName,
          status: submission.status,
          reportVisibility: submission.reportVisibility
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
    route: "/api/submissions/[id]/export",
    method,
    status,
    durationMs
  });
  logApiRequest({
    route: "/api/submissions/[id]/export",
    method,
    status,
    durationMs,
    requestId,
    actorId: user.id,
    organizationId: submission.organization.id,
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
