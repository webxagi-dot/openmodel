import { NextResponse } from "next/server";

import { getAuditRequestContext, recordAuditEventSafely } from "@/lib/audit";
import { getCurrentUser, hasPermission } from "@/lib/auth";
import { logApiRequest, logEvent } from "@/lib/logger";
import { recordApiRequestMetric } from "@/lib/metrics";
import { enforceTrustedWriteRequest } from "@/lib/request-security";
import {
  abortMultipartArtifactUpload,
  buildArtifactStoragePath,
  getArtifactStorageConfig
} from "@/lib/storage";
import { getSubmissionById } from "@/lib/submissions";
import { artifactDirectUploadAbortSchema } from "@/lib/validation";

export const runtime = "nodejs";

const routePath = "/api/submissions/[id]/artifacts/direct/abort";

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
    const parsed = artifactDirectUploadAbortSchema.parse(body);
    const storageConfig = getArtifactStorageConfig();

    if (storageConfig.driver !== "s3") {
      throw new Error("Direct artifact upload abort requires ARTIFACT_STORAGE_DRIVER=s3");
    }

    const expectedStoragePath = buildArtifactStoragePath({
      artifactId: parsed.artifactId,
      submissionId: submission.id,
      fileName: parsed.fileName
    });

    if (expectedStoragePath !== parsed.storagePath) {
      throw new Error("Artifact storage path does not match the expected upload target");
    }

    await abortMultipartArtifactUpload({
      storagePath: parsed.storagePath,
      uploadId: parsed.uploadId
    });

    const durationMs = Date.now() - startedAt;

    await recordAuditEventSafely({
      action: "submission.artifact_direct_upload_aborted",
      category: "submission",
      summary: `Direct upload for ${parsed.fileName} was aborted before completion.`,
      actorId: user.id,
      organizationId: submission.organization.id,
      targetType: "submission_artifact",
      targetId: parsed.artifactId,
      targetLabel: parsed.fileName,
      ...auditContext,
      metadata: {
        submissionId: submission.id,
        fileName: parsed.fileName,
        uploadId: parsed.uploadId,
        storagePath: parsed.storagePath,
        transport: "s3_presigned_multipart"
      }
    });

    logEvent("info", "artifact.direct_upload_aborted", {
      requestId: auditContext.requestId,
      actorId: user.id,
      organizationId: submission.organization.id,
      submissionId: submission.id,
      artifactId: parsed.artifactId,
      fileName: parsed.fileName,
      storagePath: parsed.storagePath,
      durationMs
    });
    recordApiRequestMetric({ route: routePath, method: "POST", status: 200, durationMs });
    logApiRequest({
      route: routePath,
      method: "POST",
      status: 200,
      durationMs,
      requestId,
      actorId: user.id,
      organizationId: submission.organization.id,
      result: "aborted"
    });

    return NextResponse.json({ status: "aborted" });
  } catch (error) {
    const durationMs = Date.now() - startedAt;

    recordApiRequestMetric({ route: routePath, method: "POST", status: 400, durationMs });
    logEvent("warn", "artifact.direct_upload_abort_failed", {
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
      result: "abort_failed",
      error: error instanceof Error ? error.message : "Unable to abort direct upload"
    });

    if (error instanceof Error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ error: "Unable to abort direct upload" }, { status: 400 });
  }
}
