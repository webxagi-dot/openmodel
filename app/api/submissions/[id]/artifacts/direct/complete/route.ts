import { NextResponse } from "next/server";

import { getAuditRequestContext, recordAuditEventSafely } from "@/lib/audit";
import { getCurrentUser, hasPermission } from "@/lib/auth";
import { logApiRequest, logEvent } from "@/lib/logger";
import { recordApiRequestMetric, recordArtifactTransferMetric } from "@/lib/metrics";
import { enforceTrustedWriteRequest } from "@/lib/request-security";
import {
  buildArtifactStoragePath,
  completeMultipartArtifactUpload,
  getArtifactStorageConfig,
  statArtifactFile
} from "@/lib/storage";
import { createSubmissionArtifact, getSubmissionById } from "@/lib/submissions";
import { artifactDirectUploadCompleteSchema } from "@/lib/validation";

export const runtime = "nodejs";

const routePath = "/api/submissions/[id]/artifacts/direct/complete";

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
    logEvent("warn", "artifact.direct_upload_complete_submission_missing", {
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
    logEvent("warn", "artifact.direct_upload_complete_denied", {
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
    const parsed = artifactDirectUploadCompleteSchema.parse(body);
    const storageConfig = getArtifactStorageConfig();

    if (storageConfig.driver !== "s3") {
      throw new Error("Direct artifact upload completion requires ARTIFACT_STORAGE_DRIVER=s3");
    }

    const expectedStoragePath = buildArtifactStoragePath({
      artifactId: parsed.artifactId,
      submissionId: submission.id,
      fileName: parsed.fileName
    });

    if (expectedStoragePath !== parsed.storagePath) {
      throw new Error("Artifact storage path does not match the expected upload target");
    }

    await completeMultipartArtifactUpload({
      storagePath: parsed.storagePath,
      uploadId: parsed.uploadId,
      parts: parsed.parts
    });

    const storedArtifact = await statArtifactFile(parsed.storagePath);

    if (storedArtifact.size !== parsed.sizeBytes) {
      throw new Error(`Uploaded artifact size mismatch: expected ${parsed.sizeBytes} bytes but found ${storedArtifact.size}`);
    }

    const updatedSubmission = await createSubmissionArtifact(submission.id, {
      label: parsed.label,
      artifactType: parsed.artifactType,
      actorId: user.id,
      artifactId: parsed.artifactId,
      fileName: parsed.fileName,
      mimeType: parsed.mimeType,
      sizeBytes: storedArtifact.size,
      checksumSha256: parsed.checksumSha256,
      storagePath: parsed.storagePath,
      url: `/api/artifacts/${parsed.artifactId}`
    });
    const durationMs = Date.now() - startedAt;

    recordArtifactTransferMetric({
      direction: "upload",
      result: "succeeded",
      artifactType: parsed.artifactType,
      sizeBytes: storedArtifact.size
    });
    await recordAuditEventSafely({
      action: "submission.artifact_uploaded",
      category: "submission",
      summary: `${parsed.label} was uploaded to ${submission.releaseName}.`,
      actorId: user.id,
      organizationId: submission.organization.id,
      targetType: "submission_artifact",
      targetId: parsed.artifactId,
      targetLabel: parsed.label,
      ...auditContext,
      metadata: {
        submissionId: submission.id,
        fileName: parsed.fileName,
        mimeType: parsed.mimeType || null,
        sizeBytes: storedArtifact.size,
        checksumSha256: parsed.checksumSha256 || null,
        storagePath: parsed.storagePath,
        uploadId: parsed.uploadId,
        transport: "s3_presigned_multipart"
      }
    });

    logEvent("info", "artifact.direct_upload_completed", {
      requestId: auditContext.requestId,
      actorId: user.id,
      organizationId: submission.organization.id,
      submissionId: submission.id,
      artifactId: parsed.artifactId,
      artifactType: parsed.artifactType,
      fileName: parsed.fileName,
      sizeBytes: storedArtifact.size,
      checksumSha256: parsed.checksumSha256,
      storagePath: parsed.storagePath,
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
      result: "uploaded"
    });

    return NextResponse.json({ submission: updatedSubmission }, { status: 201 });
  } catch (error) {
    const durationMs = Date.now() - startedAt;

    recordApiRequestMetric({ route: routePath, method: "POST", status: 400, durationMs });
    recordArtifactTransferMetric({ direction: "upload", result: "failed" });
    logEvent("warn", "artifact.direct_upload_complete_failed", {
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
      result: "direct_upload_complete_failed",
      error: error instanceof Error ? error.message : "Unable to finalize direct upload"
    });

    if (error instanceof Error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ error: "Unable to finalize direct upload" }, { status: 400 });
  }
}
