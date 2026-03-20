import { NextResponse } from "next/server";

import { resolveDatabaseProvider } from "@/lib/database-config";
import { logApiRequest, logEvent } from "@/lib/logger";
import { recordApiRequestMetric, setSubsystemHealthMetric } from "@/lib/metrics";
import { prisma } from "@/lib/prisma";
import { getRateLimitProviderDescriptor } from "@/lib/rate-limit";
import { getRuntimeMode } from "@/lib/runtime-env";
import { getArtifactStorageConfig, probeArtifactStorage } from "@/lib/storage";

type HealthCheckStatus = "up" | "down";

export async function GET(request: Request) {
  const startedAt = Date.now();
  const requestId = request.headers.get("x-request-id")?.trim() || undefined;
  const storageConfig = getArtifactStorageConfig();
  const runtime = {
    mode: getRuntimeMode(),
    databaseProvider: resolveDatabaseProvider({
      explicitProvider: process.env.OMH_DATABASE_PROVIDER,
      databaseUrl: process.env.DATABASE_URL
    }),
    rateLimitProvider: getRateLimitProviderDescriptor(),
    artifactStorageDriver: storageConfig.driver,
    ...(storageConfig.driver === "s3"
      ? {
          artifactStorageUploadSignedUrlTtlSeconds: storageConfig.uploadSignedUrlTtlSeconds,
          artifactStorageDownloadSignedUrlTtlSeconds: storageConfig.downloadSignedUrlTtlSeconds,
          artifactStorageAbortIncompleteMultipartDays: storageConfig.abortIncompleteMultipartDays ?? null
        }
      : {})
  };
  const checks: {
    database: { status: HealthCheckStatus; provider: string };
    storage: { status: HealthCheckStatus; driver?: string };
  } = {
    database: { status: "down", provider: runtime.databaseProvider },
    storage: { status: "down", driver: runtime.artifactStorageDriver }
  };
  const errors: string[] = [];

  try {
    await prisma.$queryRawUnsafe("SELECT 1");
    checks.database.status = "up";
  } catch (error) {
    errors.push(error instanceof Error ? `database: ${error.message}` : "database: probe failed");
  }

  try {
    const probe = await probeArtifactStorage();
    checks.storage.status = probe.status;
  } catch (error) {
    errors.push(error instanceof Error ? `storage: ${error.message}` : "storage: probe failed");
  }

  setSubsystemHealthMetric({ subsystem: "database", status: checks.database.status });
  setSubsystemHealthMetric({ subsystem: "storage", status: checks.storage.status });

  const status = errors.length === 0 ? "ok" : "degraded";
  const statusCode = status === "ok" ? 200 : 503;
  const durationMs = Date.now() - startedAt;

  logEvent(statusCode === 200 ? "info" : "warn", "health.probe", {
    requestId,
    status,
    runtime,
    checks,
    errors,
    durationMs
  });
  recordApiRequestMetric({
    route: "/api/health",
    method: "GET",
    status: statusCode,
    durationMs
  });
  logApiRequest({
    route: "/api/health",
    method: "GET",
    status: statusCode,
    durationMs,
    requestId,
    result: status
  });

  return NextResponse.json(
    {
      status,
      timestamp: new Date().toISOString(),
      durationMs,
      requestId,
      runtime,
      checks,
      ...(errors.length > 0 ? { errors } : {})
    },
    {
      status: statusCode,
      headers: {
        "Cache-Control": "no-store"
      }
    }
  );
}
