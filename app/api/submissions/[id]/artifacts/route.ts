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
import { persistArtifactFile } from "@/lib/storage";
import { createSubmissionArtifact, getSubmissionById } from "@/lib/submissions";
import { artifactUploadSchema } from "@/lib/validation";

export const runtime = "nodejs";

const maxArtifactSizeBytes = 25 * 1024 * 1024;

export async function POST(
  request: Request,
  { params }: { params: { id: string } }
) {
  const startedAt = Date.now();
  const user = await getCurrentUser();
  const submission = await getSubmissionById(params.id);
  const auditContext = getAuditRequestContext(request);

  if (!submission) {
    const durationMs = Date.now() - startedAt;

    recordApiRequestMetric({
      route: "/api/submissions/[id]/artifacts",
      method: "POST",
      status: 404,
      durationMs
    });
    recordArtifactTransferMetric({ direction: "upload", result: "not_found" });
    logEvent("warn", "artifact.upload_submission_missing", {
      requestId: auditContext.requestId,
      submissionId: params.id,
      durationMs
    });
    logApiRequest({
      route: "/api/submissions/[id]/artifacts",
      method: "POST",
      status: 404,
      durationMs,
      requestId: auditContext.requestId,
      actorId: user?.id,
      result: "submission_not_found"
    });
    return NextResponse.json({ error: "Submission not found" }, { status: 404 });
  }

  if (!user || !hasPermission(user, "submission.artifact.upload", { organizationSlug: submission.organization.slug })) {
    const status = user ? 403 : 401;
    const durationMs = Date.now() - startedAt;

    recordApiRequestMetric({
      route: "/api/submissions/[id]/artifacts",
      method: "POST",
      status,
      durationMs
    });
    recordArtifactTransferMetric({ direction: "upload", result: "unauthorized" });
    logEvent("warn", "artifact.upload_denied", {
      requestId: auditContext.requestId,
      actorId: user?.id,
      organizationId: submission.organization.id,
      submissionId: submission.id,
      durationMs
    });
    logApiRequest({
      route: "/api/submissions/[id]/artifacts",
      method: "POST",
      status,
      durationMs,
      requestId: auditContext.requestId,
      actorId: user?.id,
      organizationId: submission.organization.id,
      result: "unauthorized"
    });
    return NextResponse.json({ error: "Unauthorized" }, { status });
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
    recordArtifactTransferMetric({ direction: "upload", result: "rate_limited" });
    await recordAuditEventSafely({
      action: "submission.artifact_upload.rate_limited",
      category: "submission",
      summary: `${user.email} hit the artifact upload rate limit for ${submission.releaseName}.`,
      actorId: user.id,
      organizationId: submission.organization.id,
      targetType: "submission",
      targetId: submission.id,
      targetLabel: submission.releaseName,
      ...auditContext
    });

    logEvent("warn", "artifact.upload_rate_limited", {
      requestId: auditContext.requestId,
      actorId: user.id,
      organizationId: submission.organization.id,
      submissionId: submission.id,
      durationMs
    });
    recordApiRequestMetric({
      route: "/api/submissions/[id]/artifacts",
      method: "POST",
      status: 429,
      durationMs
    });
    logApiRequest({
      route: "/api/submissions/[id]/artifacts",
      method: "POST",
      status: 429,
      durationMs,
      requestId: auditContext.requestId,
      actorId: user.id,
      organizationId: submission.organization.id,
      result: "rate_limited"
    });

    return NextResponse.json(
      { error: "Too many artifact uploads created recently. Please wait and try again." },
      { status: 429, headers: createRateLimitHeaders(rateLimit) }
    );
  }

  try {
    const formData = await request.formData();
    const parsed = artifactUploadSchema.parse({
      label: formData.get("label"),
      artifactType: formData.get("artifactType")
    });
    const file = formData.get("file");

    if (!(file instanceof File)) {
      const durationMs = Date.now() - startedAt;

      recordApiRequestMetric({
        route: "/api/submissions/[id]/artifacts",
        method: "POST",
        status: 400,
        durationMs
      });
      recordArtifactTransferMetric({ direction: "upload", result: "failed", artifactType: parsed.artifactType });
      logEvent("warn", "artifact.upload_missing_file", {
        requestId: auditContext.requestId,
        actorId: user.id,
        organizationId: submission.organization.id,
        submissionId: submission.id,
        artifactType: parsed.artifactType,
        durationMs
      });
      logApiRequest({
        route: "/api/submissions/[id]/artifacts",
        method: "POST",
        status: 400,
        durationMs,
        requestId: auditContext.requestId,
        actorId: user.id,
        organizationId: submission.organization.id,
        result: "missing_file"
      });
      return NextResponse.json({ error: "Artifact file is required" }, { status: 400 });
    }

    if (file.size <= 0) {
      const durationMs = Date.now() - startedAt;

      recordApiRequestMetric({
        route: "/api/submissions/[id]/artifacts",
        method: "POST",
        status: 400,
        durationMs
      });
      recordArtifactTransferMetric({ direction: "upload", result: "failed", artifactType: parsed.artifactType });
      logEvent("warn", "artifact.upload_empty_file", {
        requestId: auditContext.requestId,
        actorId: user.id,
        organizationId: submission.organization.id,
        submissionId: submission.id,
        artifactType: parsed.artifactType,
        durationMs
      });
      logApiRequest({
        route: "/api/submissions/[id]/artifacts",
        method: "POST",
        status: 400,
        durationMs,
        requestId: auditContext.requestId,
        actorId: user.id,
        organizationId: submission.organization.id,
        result: "empty_file"
      });
      return NextResponse.json({ error: "Artifact file is empty" }, { status: 400 });
    }

    if (file.size > maxArtifactSizeBytes) {
      const durationMs = Date.now() - startedAt;

      recordApiRequestMetric({
        route: "/api/submissions/[id]/artifacts",
        method: "POST",
        status: 400,
        durationMs
      });
      recordArtifactTransferMetric({ direction: "upload", result: "failed", artifactType: parsed.artifactType });
      logEvent("warn", "artifact.upload_file_too_large", {
        requestId: auditContext.requestId,
        actorId: user.id,
        organizationId: submission.organization.id,
        submissionId: submission.id,
        artifactType: parsed.artifactType,
        sizeBytes: file.size,
        durationMs
      });
      logApiRequest({
        route: "/api/submissions/[id]/artifacts",
        method: "POST",
        status: 400,
        durationMs,
        requestId: auditContext.requestId,
        actorId: user.id,
        organizationId: submission.organization.id,
        result: "file_too_large"
      });
      return NextResponse.json(
        { error: "Artifact file must be 25 MB or smaller" },
        { status: 400 }
      );
    }

    const artifactId = randomUUID();
    const fileName = file.name || `${parsed.artifactType}.bin`;
    const bytes = Buffer.from(await file.arrayBuffer());
    const persistedFile = await persistArtifactFile({
      artifactId,
      submissionId: submission.id,
      fileName,
      bytes,
      mimeType: file.type || undefined
    });
    const updatedSubmission = await createSubmissionArtifact(submission.id, {
      ...parsed,
      actorId: user.id,
      artifactId,
      fileName,
      mimeType: file.type || undefined,
      sizeBytes: file.size,
      checksumSha256: persistedFile.checksumSha256,
      storagePath: persistedFile.storagePath,
      url: `/api/artifacts/${artifactId}`
    });
    const durationMs = Date.now() - startedAt;

    recordArtifactTransferMetric({
      direction: "upload",
      result: "succeeded",
      artifactType: parsed.artifactType,
      sizeBytes: file.size
    });
    await recordAuditEventSafely({
      action: "submission.artifact_uploaded",
      category: "submission",
      summary: `${parsed.label} was uploaded to ${submission.releaseName}.`,
      actorId: user.id,
      organizationId: submission.organization.id,
      targetType: "submission_artifact",
      targetId: artifactId,
      targetLabel: parsed.label,
      ...auditContext,
      metadata: {
        submissionId: submission.id,
        fileName,
        mimeType: file.type || null,
        sizeBytes: file.size,
        checksumSha256: persistedFile.checksumSha256
      }
    });

    logEvent("info", "artifact.upload_succeeded", {
      requestId: auditContext.requestId,
      actorId: user.id,
      organizationId: submission.organization.id,
      submissionId: submission.id,
      artifactId,
      artifactType: parsed.artifactType,
      fileName,
      sizeBytes: file.size,
      checksumSha256: persistedFile.checksumSha256,
      durationMs
    });
    recordApiRequestMetric({
      route: "/api/submissions/[id]/artifacts",
      method: "POST",
      status: 201,
      durationMs
    });
    logApiRequest({
      route: "/api/submissions/[id]/artifacts",
      method: "POST",
      status: 201,
      durationMs,
      requestId: auditContext.requestId,
      actorId: user.id,
      organizationId: submission.organization.id,
      result: "uploaded"
    });

    return NextResponse.json({ submission: updatedSubmission }, { status: 201 });
  } catch (error) {
    const durationMs = Date.now() - startedAt;

    recordApiRequestMetric({
      route: "/api/submissions/[id]/artifacts",
      method: "POST",
      status: 400,
      durationMs
    });
    recordArtifactTransferMetric({ direction: "upload", result: "failed" });
    logEvent("warn", "artifact.upload_failed", {
      requestId: auditContext.requestId,
      actorId: user.id,
      organizationId: submission.organization.id,
      submissionId: submission.id,
      error,
      durationMs
    });
    logApiRequest({
      route: "/api/submissions/[id]/artifacts",
      method: "POST",
      status: 400,
      durationMs,
      requestId: auditContext.requestId,
      actorId: user.id,
      organizationId: submission.organization.id,
      result: "upload_failed",
      error: error instanceof Error ? error.message : "Unable to upload artifact"
    });

    if (error instanceof Error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ error: "Unable to upload artifact" }, { status: 400 });
  }
}
