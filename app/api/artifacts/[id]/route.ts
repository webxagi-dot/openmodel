import { NextResponse } from "next/server";

import { getCurrentUser, hasPermission } from "@/lib/auth";
import { isRequestFresh } from "@/lib/http-cache";
import { createMethodAwareJsonResponse } from "@/lib/http-responses";
import { logApiRequest, logEvent } from "@/lib/logger";
import { recordApiRequestMetric, recordArtifactTransferMetric } from "@/lib/metrics";
import { buildArtifactEntityTag, computeArtifactChecksum, getArtifactStorageConfig, getSignedArtifactReadUrl, readArtifactFile, statArtifactFile } from "@/lib/storage";
import { getArtifactById } from "@/lib/submissions";

export const runtime = "nodejs";

const publicReportStatuses = new Set(["approved", "in_review", "changes_requested", "rejected"]);

async function handleRequest(
  request: Request,
  { params }: { params: { id: string } }
) {
  const startedAt = Date.now();
  const method = request.method || "GET";
  const headOnly = method === "HEAD";
  const shouldTrackTransfer = method === "GET";
  const requestId = request.headers.get("x-request-id")?.trim() || undefined;
  const artifact = await getArtifactById(params.id);

  if (!artifact) {
    const durationMs = Date.now() - startedAt;

    recordApiRequestMetric({
      route: "/api/artifacts/[id]",
      method,
      status: 404,
      durationMs
    });
    if (shouldTrackTransfer) {
      recordArtifactTransferMetric({ direction: "download", result: "not_found" });
    }
    logEvent("warn", "artifact.download_not_found", {
      requestId,
      artifactId: params.id,
      durationMs,
      method
    });
    logApiRequest({
      route: "/api/artifacts/[id]",
      method,
      status: 404,
      durationMs,
      requestId,
      result: "not_found"
    });
    return createMethodAwareJsonResponse(request, { error: "Artifact not found" }, { status: 404 });
  }

  const isPublicArtifact =
    artifact.submission.reportVisibility === "public" && publicReportStatuses.has(artifact.submission.status);
  const cacheControl = isPublicArtifact ? "public, max-age=3600, stale-while-revalidate=86400" : "private, no-store";

  if (!isPublicArtifact) {
    const user = await getCurrentUser();

    if (!user || !hasPermission(user, "submission.read", { organizationSlug: artifact.submission.organization.slug })) {
      const status = user ? 403 : 401;
      const durationMs = Date.now() - startedAt;

      recordApiRequestMetric({
        route: "/api/artifacts/[id]",
        method,
        status,
        durationMs
      });
      if (shouldTrackTransfer) {
        recordArtifactTransferMetric({
          direction: "download",
          result: "unauthorized",
          artifactType: artifact.artifactType
        });
      }
      logEvent("warn", "artifact.download_denied", {
        requestId,
        actorId: user?.id,
        organizationSlug: artifact.submission.organization.slug,
        artifactId: artifact.id,
        durationMs,
        method
      });
      logApiRequest({
        route: "/api/artifacts/[id]",
        method,
        status,
        durationMs,
        requestId,
        actorId: user?.id,
        organizationSlug: artifact.submission.organization.slug,
        result: "unauthorized"
      });
      return createMethodAwareJsonResponse(request, { error: "Unauthorized" }, { status });
    }
  }

  if (!artifact.storagePath) {
    const durationMs = Date.now() - startedAt;

    recordApiRequestMetric({
      route: "/api/artifacts/[id]",
      method,
      status: 307,
      durationMs
    });
    if (shouldTrackTransfer) {
      recordArtifactTransferMetric({
        direction: "download",
        result: "redirected",
        artifactType: artifact.artifactType
      });
    }
    logEvent("info", "artifact.download_redirected", {
      requestId,
      organizationSlug: artifact.submission.organization.slug,
      artifactId: artifact.id,
      artifactType: artifact.artifactType,
      durationMs,
      method
    });
    logApiRequest({
      route: "/api/artifacts/[id]",
      method,
      status: 307,
      durationMs,
      requestId,
      organizationSlug: artifact.submission.organization.slug,
      result: "redirected"
    });
    return NextResponse.redirect(new URL(artifact.url, request.url));
  }

  try {
    const storageConfig = getArtifactStorageConfig();
    const canUseSignedRedirect = !headOnly && storageConfig.driver === "s3";
    let bytes: Buffer | null = null;
    let sizeBytes: number | null = null;
    let checksumSha256 = artifact.checksumSha256 ?? null;

    if (!canUseSignedRedirect && !checksumSha256) {
      bytes = await readArtifactFile(artifact.storagePath);
      sizeBytes = bytes.byteLength;
      checksumSha256 = computeArtifactChecksum(bytes);
    }

    const etag = buildArtifactEntityTag(checksumSha256);

    if (etag && isRequestFresh(request, etag)) {
      const durationMs = Date.now() - startedAt;

      recordApiRequestMetric({
        route: "/api/artifacts/[id]",
        method,
        status: 304,
        durationMs
      });
      if (shouldTrackTransfer) {
        recordArtifactTransferMetric({
          direction: "download",
          result: "not_modified",
          artifactType: artifact.artifactType
        });
      }
      logEvent("info", "artifact.download_not_modified", {
        requestId,
        organizationSlug: artifact.submission.organization.slug,
        artifactId: artifact.id,
        artifactType: artifact.artifactType,
        checksumSha256,
        durationMs,
        method
      });
      logApiRequest({
        route: "/api/artifacts/[id]",
        method,
        status: 304,
        durationMs,
        requestId,
        organizationSlug: artifact.submission.organization.slug,
        result: "not_modified"
      });

      return new NextResponse(null, {
        status: 304,
        headers: {
          "Cache-Control": cacheControl,
          ETag: etag,
          ...(checksumSha256 ? { "X-Checksum-SHA256": checksumSha256 } : {})
        }
      });
    }

    if (canUseSignedRedirect) {
      const signedUrl = await getSignedArtifactReadUrl({
        storagePath: artifact.storagePath,
        fileName: artifact.fileName || artifact.label,
        mimeType: artifact.mimeType || undefined
      });

      if (!signedUrl) {
        throw new Error("S3 artifact download redirect is unavailable for the current storage driver");
      }

      const durationMs = Date.now() - startedAt;

      recordApiRequestMetric({
        route: "/api/artifacts/[id]",
        method,
        status: 307,
        durationMs
      });
      if (shouldTrackTransfer) {
        recordArtifactTransferMetric({
          direction: "download",
          result: "redirected",
          artifactType: artifact.artifactType
        });
      }
      logEvent("info", "artifact.download_signed_redirected", {
        requestId,
        organizationSlug: artifact.submission.organization.slug,
        artifactId: artifact.id,
        artifactType: artifact.artifactType,
        checksumSha256,
        durationMs,
        method,
        expiresInSeconds: storageConfig.downloadSignedUrlTtlSeconds
      });
      logApiRequest({
        route: "/api/artifacts/[id]",
        method,
        status: 307,
        durationMs,
        requestId,
        organizationSlug: artifact.submission.organization.slug,
        result: "signed_redirected"
      });

      return NextResponse.redirect(new URL(signedUrl), {
        status: 307,
        headers: {
          "Cache-Control": "private, no-store",
          "Referrer-Policy": "no-referrer",
          ...(etag ? { ETag: etag } : {}),
          ...(checksumSha256 ? { "X-Checksum-SHA256": checksumSha256 } : {})
        }
      });
    }

    if (headOnly) {
      if (sizeBytes === null) {
        sizeBytes = (await statArtifactFile(artifact.storagePath)).size;
      }
    } else if (!bytes) {
      bytes = await readArtifactFile(artifact.storagePath);
      sizeBytes = bytes.byteLength;
    }

    const durationMs = Date.now() - startedAt;
    const resolvedSizeBytes = sizeBytes ?? 0;

    recordApiRequestMetric({
      route: "/api/artifacts/[id]",
      method,
      status: 200,
      durationMs
    });
    if (shouldTrackTransfer) {
      recordArtifactTransferMetric({
        direction: "download",
        result: "succeeded",
        artifactType: artifact.artifactType,
        sizeBytes: resolvedSizeBytes
      });
    }
    logEvent("info", headOnly ? "artifact.download_head_succeeded" : checksumSha256 === artifact.checksumSha256 ? "artifact.download_succeeded" : "artifact.download_checksum_computed", {
      requestId,
      organizationSlug: artifact.submission.organization.slug,
      artifactId: artifact.id,
      artifactType: artifact.artifactType,
      sizeBytes: resolvedSizeBytes,
      checksumSha256,
      durationMs,
      method
    });
    logApiRequest({
      route: "/api/artifacts/[id]",
      method,
      status: 200,
      durationMs,
      requestId,
      organizationSlug: artifact.submission.organization.slug,
      result: headOnly ? "metadata" : "downloaded"
    });

    return new NextResponse(headOnly ? null : bytes, {
      headers: {
        "Content-Type": artifact.mimeType || "application/octet-stream",
        "Content-Length": String(resolvedSizeBytes),
        "Content-Disposition": `attachment; filename="${encodeURIComponent(artifact.fileName || artifact.label)}"`,
        "Cache-Control": cacheControl,
        ...(etag ? { ETag: etag } : {}),
        ...(checksumSha256 ? { "X-Checksum-SHA256": checksumSha256 } : {})
      }
    });
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") {
      const durationMs = Date.now() - startedAt;

      recordApiRequestMetric({
        route: "/api/artifacts/[id]",
        method,
        status: 404,
        durationMs
      });
      if (shouldTrackTransfer) {
        recordArtifactTransferMetric({
          direction: "download",
          result: "missing",
          artifactType: artifact.artifactType
        });
      }
      logEvent("warn", "artifact.download_file_missing", {
        requestId,
        organizationSlug: artifact.submission.organization.slug,
        artifactId: artifact.id,
        artifactType: artifact.artifactType,
        durationMs,
        method
      });
      logApiRequest({
        route: "/api/artifacts/[id]",
        method,
        status: 404,
        durationMs,
        requestId,
        organizationSlug: artifact.submission.organization.slug,
        result: "file_missing"
      });
      return createMethodAwareJsonResponse(request, { error: "Artifact file is missing" }, { status: 404 });
    }

    const durationMs = Date.now() - startedAt;

    recordApiRequestMetric({
      route: "/api/artifacts/[id]",
      method,
      status: 500,
      durationMs
    });
    if (shouldTrackTransfer) {
      recordArtifactTransferMetric({
        direction: "download",
        result: "failed",
        artifactType: artifact.artifactType
      });
    }
    logEvent("error", "artifact.download_failed", {
      requestId,
      organizationSlug: artifact.submission.organization.slug,
      artifactId: artifact.id,
      artifactType: artifact.artifactType,
      error,
      durationMs,
      method
    });
    logApiRequest({
      route: "/api/artifacts/[id]",
      method,
      status: 500,
      durationMs,
      requestId,
      organizationSlug: artifact.submission.organization.slug,
      result: "download_failed",
      error: error instanceof Error ? error.message : "Unable to read artifact"
    });
    return createMethodAwareJsonResponse(request, { error: "Unable to read artifact" }, { status: 500 });
  }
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
