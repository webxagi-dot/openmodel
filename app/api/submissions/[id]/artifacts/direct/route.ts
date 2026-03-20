import { randomUUID } from "crypto";

import { NextResponse } from "next/server";

import { getAuditRequestContext, recordAuditEventSafely } from "@/lib/audit";
import { getCurrentUser, hasPermission } from "@/lib/auth";
import { logApiRequest, logEvent } from "@/lib/logger";
import {
  recordApiRequestMetric,
  recordArtifactTransferMetric,
  recordRateLimitMetric
} from "@/lib/metrics";
import { buildRateLimitKey, createRateLimitHeaders, enforceRateLimit } from "@/lib/rate-limit";
import { enforceTrustedWriteRequest } from "@/lib/request-security";
import { createMultipartArtifactUpload, getArtifactStorageConfig } from "@/lib/storage";
import { getSubmissionById } from "@/lib/submissions";
import { artifactDirectUploadInitSchema } from "@/lib/validation";

export const runtime = "nodejs";

const routePath = "/api/submissions/[id]/artifacts/direct";
const multipartPartSizeBytes = 8 * 1024 * 1024;

export async function POST(
  request: Request,
  { params }: { params: { id: string } }
) {
  const startedAt = Date.now();
  const requestId = request.headers.get("x-request-id")?.trim() || undefined;
  const trustedWriteResponse = await enforceTrustedWriteRequest(request);

  if (trustedWriteResponse) {
    return trustedWriteResponse;
  }

  const user = await getCurrentUser();
  const submission = await getSubmissionById(params.id);
  const auditContext = getAuditRequestContext(request);

  if (!submission) {
    const durationMs = Date.now() - startedAt;

    recordApiRequestMetric({ route: routePath, method: "POST", status: 404, durationMs });
    logEvent("warn", "artifact.direct_upload_submission_missing", {
      requestId: auditContext.requestId,
      submissionId: params.id,
      durationMs
    });
    logApiRequest({
      route: routePath,
      method: "POST",
      status: 404,
      durationMs,
      requestId,
      actorId: user?.id,
      result: "submission_not_found"
    });
    return NextResponse.json({ error: "Submission not found" }, { status: 404 });
  }

  if (!user || !hasPermission(user, "submission.artifact.upload", { organizationSlug: submission.organization.slug })) {
    const status = user ? 403 : 401;
    const durationMs = Date.now() - startedAt;

    recordApiRequestMetric({ route: routePath, method: "POST", status, durationMs });
    recordArtifactTransferMetric({ direction: "upload", result: "unauthorized" });
    logEvent("warn", "artifact.direct_upload_denied", {
      requestId: auditContext.requestId,
      actorId: user?.id,
      organizationId: submission.organization.id,
      submissionId: submission.id,
      durationMs
    });
    logApiRequest({
      route: routePath,
      method: "POST",
      status,
      durationMs,
      requestId,
      actorId: user?.id,
      organizationId: submission.organization.id,
      result: "unauthorized"
    });
    return NextResponse.json({ error: "Unauthorized" }, { status });
  }

  try {
    const body = await request.json();
    const parsed = artifactDirectUploadInitSchema.parse(body);
    const storageConfig = getArtifactStorageConfig();

    if (storageConfig.driver !== "s3") {
      const durationMs = Date.now() - startedAt;

      recordApiRequestMetric({ route: routePath, method: "POST", status: 200, durationMs });
      logApiRequest({
        route: routePath,
        method: "POST",
        status: 200,
        durationMs,
        requestId,
        actorId: user.id,
        organizationId: submission.organization.id,
        result: "proxy_mode"
      });
      return NextResponse.json({
        upload: {
          mode: "proxy"
        }
      });
    }

    const rateLimit = await enforceRateLimit({
      key: buildRateLimitKey({
        scope: "artifact.upload",
        request,
        userId: user.id,
        extra: submission.id
      }),
      limit: 20,
      windowMs: 60 * 60 * 1000
    });

    if (!rateLimit.allowed) {
      const durationMs = Date.now() - startedAt;

      recordRateLimitMetric("artifact.upload");
      recordArtifactTransferMetric({ direction: "upload", result: "rate_limited", artifactType: parsed.artifactType });
      await recordAuditEventSafely({
        action: "submission.artifact_direct_upload.rate_limited",
        category: "submission",
        summary: `${user.email} hit the direct artifact upload rate limit for ${submission.releaseName}.`,
        actorId: user.id,
        organizationId: submission.organization.id,
        targetType: "submission",
        targetId: submission.id,
        targetLabel: submission.releaseName,
        ...auditContext
      });
      logEvent("warn", "artifact.direct_upload_rate_limited", {
        requestId: auditContext.requestId,
        actorId: user.id,
        organizationId: submission.organization.id,
        submissionId: submission.id,
        durationMs
      });
      recordApiRequestMetric({ route: routePath, method: "POST", status: 429, durationMs });
      logApiRequest({
        route: routePath,
        method: "POST",
        status: 429,
        durationMs,
        requestId,
        actorId: user.id,
        organizationId: submission.organization.id,
        result: "rate_limited"
      });

      return NextResponse.json(
        { error: "Too many artifact uploads created recently. Please wait and try again." },
        { status: 429, headers: createRateLimitHeaders(rateLimit) }
      );
    }

    const artifactId = randomUUID();
    const fileName = parsed.fileName || `${parsed.artifactType}.bin`;
    const upload = await createMultipartArtifactUpload({
      artifactId,
      submissionId: submission.id,
      fileName,
      sizeBytes: parsed.sizeBytes,
      mimeType: parsed.mimeType,
      checksumSha256: parsed.checksumSha256,
      partSizeBytes: multipartPartSizeBytes
    });

    if (!upload) {
      throw new Error("Direct artifact upload is unavailable for the current storage driver");
    }

    const durationMs = Date.now() - startedAt;

    await recordAuditEventSafely({
      action: "submission.artifact_direct_upload_initialized",
      category: "submission",
      summary: `${parsed.label} direct upload was initialized for ${submission.releaseName}.`,
      actorId: user.id,
      organizationId: submission.organization.id,
      targetType: "submission_artifact",
      targetId: artifactId,
      targetLabel: parsed.label,
      ...auditContext,
      metadata: {
        submissionId: submission.id,
        fileName,
        mimeType: parsed.mimeType || null,
        sizeBytes: parsed.sizeBytes,
        checksumSha256: parsed.checksumSha256 || null,
        uploadId: upload.uploadId,
        storagePath: upload.storagePath,
        partCount: upload.parts.length,
        transport: "s3_presigned_multipart"
      }
    });

    logEvent("info", "artifact.direct_upload_initialized", {
      requestId: auditContext.requestId,
      actorId: user.id,
      organizationId: submission.organization.id,
      submissionId: submission.id,
      artifactId,
      artifactType: parsed.artifactType,
      fileName,
      sizeBytes: parsed.sizeBytes,
      checksumSha256: parsed.checksumSha256,
      uploadId: upload.uploadId,
      storagePath: upload.storagePath,
      partCount: upload.parts.length,
      durationMs
    });
    recordApiRequestMetric({ route: routePath, method: "POST", status: 201, durationMs });
    logApiRequest({
      route: routePath,
      method: "POST",
      status: 201,
      durationMs,
      requestId,
      actorId: user.id,
      organizationId: submission.organization.id,
      result: "direct_upload_initialized"
    });

    return NextResponse.json(
      {
        upload: {
          mode: "multipart",
          artifactId,
          fileName,
          url: `/api/artifacts/${artifactId}`,
          ...upload
        }
      },
      { status: 201 }
    );
  } catch (error) {
    const durationMs = Date.now() - startedAt;

    recordApiRequestMetric({ route: routePath, method: "POST", status: 400, durationMs });
    recordArtifactTransferMetric({ direction: "upload", result: "failed" });
    logEvent("warn", "artifact.direct_upload_init_failed", {
      requestId: auditContext.requestId,
      actorId: user.id,
      organizationId: submission.organization.id,
      submissionId: submission.id,
      error,
      durationMs
    });
    logApiRequest({
      route: routePath,
      method: "POST",
      status: 400,
      durationMs,
      requestId,
      actorId: user.id,
      organizationId: submission.organization.id,
      result: "direct_upload_init_failed",
      error: error instanceof Error ? error.message : "Unable to initialize direct upload"
    });

    if (error instanceof Error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ error: "Unable to initialize direct upload" }, { status: 400 });
  }
}
