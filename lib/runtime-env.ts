import "server-only";

import {
  inferDatabaseProviderFromUrl,
  normalizeDatabaseProvider,
  resolveDatabaseProvider,
  type DatabaseProvider
} from "@/lib/database-config";
import { logEvent } from "@/lib/logger";
import { getConfiguredRateLimitProviderName } from "@/lib/rate-limit";

export type OmhRuntimeMode = "local" | "preview" | "production";

type RuntimeEnvValidation = {
  mode: OmhRuntimeMode;
  errors: string[];
  warnings: string[];
  appOrigin?: string;
  publicAppOrigin?: string;
  databaseDriver: "unset" | "sqlite" | "other";
  databaseProvider: DatabaseProvider;
  artifactStorageDriver: string;
  rateLimitProvider: string;
  allowUnsafeSingleNodeProduction: boolean;
};

const VALID_RUNTIME_MODES = new Set<OmhRuntimeMode>(["local", "preview", "production"]);

let cachedValidationKey: string | null = null;
let cachedValidation: RuntimeEnvValidation | null = null;
let cachedError: Error | null = null;

function normalizeOrigin(value?: string | null) {
  if (!value) {
    return null;
  }

  try {
    const url = new URL(value);

    if (url.protocol !== "http:" && url.protocol !== "https:") {
      return null;
    }

    return url.origin.toLowerCase();
  } catch {
    return null;
  }
}

function normalizeRuntimeMode(value?: string | null): OmhRuntimeMode | null {
  const normalized = value?.trim().toLowerCase();

  if (!normalized) {
    return null;
  }

  return VALID_RUNTIME_MODES.has(normalized as OmhRuntimeMode)
    ? (normalized as OmhRuntimeMode)
    : null;
}

function parseBooleanFlag(value?: string | null) {
  switch (value?.trim().toLowerCase()) {
    case "1":
    case "true":
    case "yes":
    case "on":
      return true;
    default:
      return false;
  }
}

function normalizeArtifactStorageDriver(value?: string | null) {
  const normalized = value?.trim().toLowerCase();

  if (!normalized) {
    return null;
  }

  return normalized === "local" || normalized === "s3"
    ? normalized
    : null;
}

function getRuntimeModeFallback(): OmhRuntimeMode {
  if (process.env.NODE_ENV === "development" || process.env.NODE_ENV === "test") {
    return "local";
  }

  return "local";
}

function getConfiguredRuntimeModeErrors() {
  const errors: string[] = [];
  const rawMode = process.env.OMH_RUNTIME_MODE?.trim();
  const normalizedMode = normalizeRuntimeMode(rawMode);

  if (!rawMode) {
    if (process.env.NODE_ENV === "production") {
      errors.push("OMH_RUNTIME_MODE is required when starting the production server.");
    }

    return {
      mode: null,
      errors
    };
  }

  if (!normalizedMode) {
    errors.push("OMH_RUNTIME_MODE must be one of: local, preview, production.");
  }

  return {
    mode: normalizedMode,
    errors
  };
}

function getDatabaseDriver(databaseUrl?: string | null): RuntimeEnvValidation["databaseDriver"] {
  const inferredProvider = inferDatabaseProviderFromUrl(databaseUrl);

  if (!databaseUrl?.trim()) {
    return "unset";
  }

  return inferredProvider === "sqlite" ? "sqlite" : "other";
}

function validateConfiguredOrigins(errors: string[]) {
  const configuredOrigins = (process.env.OMH_ALLOWED_ORIGINS || "")
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean);

  for (const origin of configuredOrigins) {
    if (!normalizeOrigin(origin)) {
      errors.push(`OMH_ALLOWED_ORIGINS contains an invalid origin: ${origin}`);
    }
  }
}

function validateOriginList(envName: string, value: string | undefined, errors: string[]) {
  const entries = (value || "")
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean);

  for (const origin of entries) {
    if (!normalizeOrigin(origin)) {
      errors.push(`${envName} contains an invalid origin: ${origin}`);
    }
  }
}

function validateRuntimeEnvironment(): RuntimeEnvValidation {
  const warnings: string[] = [];
  const { mode: configuredMode, errors } = getConfiguredRuntimeModeErrors();
  const mode = configuredMode ?? getRuntimeModeFallback();
  const rawAppOrigin = process.env.APP_ORIGIN?.trim();
  const rawPublicAppOrigin = process.env.NEXT_PUBLIC_APP_ORIGIN?.trim();
  const appOrigin = normalizeOrigin(rawAppOrigin);
  const publicAppOrigin = normalizeOrigin(rawPublicAppOrigin);
  const databaseUrl = process.env.DATABASE_URL?.trim();
  const rawDatabaseProvider = process.env.OMH_DATABASE_PROVIDER?.trim();
  const normalizedExplicitDatabaseProvider = normalizeDatabaseProvider(rawDatabaseProvider);
  const inferredDatabaseProvider = inferDatabaseProviderFromUrl(databaseUrl);
  const databaseProvider = resolveDatabaseProvider({
    explicitProvider: rawDatabaseProvider,
    databaseUrl
  });
  const databaseDriver = getDatabaseDriver(databaseUrl);
  const rawArtifactStorageDriver = process.env.ARTIFACT_STORAGE_DRIVER?.trim();
  const normalizedArtifactStorageDriver = normalizeArtifactStorageDriver(rawArtifactStorageDriver);
  const artifactStorageDriver = normalizedArtifactStorageDriver || "local";
  const configuredRateLimitProvider = getConfiguredRateLimitProviderName();
  const rateLimitProvider = configuredRateLimitProvider || (process.env.OMH_RATE_LIMIT_PROVIDER?.trim().toLowerCase() || "invalid");
  const allowUnsafeSingleNodeProduction = parseBooleanFlag(process.env.OMH_ALLOW_UNSAFE_SINGLE_NODE_PRODUCTION);

  validateConfiguredOrigins(errors);

  if (rawDatabaseProvider && !normalizedExplicitDatabaseProvider) {
    errors.push("OMH_DATABASE_PROVIDER must be one of: sqlite, postgresql.");
  }

  if (databaseUrl && !inferredDatabaseProvider) {
    errors.push("DATABASE_URL must use a supported sqlite or postgresql URL scheme.");
  }

  if (
    normalizedExplicitDatabaseProvider
    && inferredDatabaseProvider
    && normalizedExplicitDatabaseProvider !== inferredDatabaseProvider
  ) {
    errors.push("OMH_DATABASE_PROVIDER must match the provider implied by DATABASE_URL.");
  }

  if (!configuredRateLimitProvider) {
    errors.push("OMH_RATE_LIMIT_PROVIDER must be one of: memory.");
  }

  if (rawArtifactStorageDriver && !normalizedArtifactStorageDriver) {
    errors.push("ARTIFACT_STORAGE_DRIVER must be one of: local, s3.");
  }

  if (artifactStorageDriver === "s3") {
    validateOriginList("ARTIFACT_STORAGE_S3_ALLOWED_ORIGINS", process.env.ARTIFACT_STORAGE_S3_ALLOWED_ORIGINS, errors);

    const s3AccessKeyId = process.env.ARTIFACT_STORAGE_S3_ACCESS_KEY_ID?.trim();
    const s3SecretAccessKey = process.env.ARTIFACT_STORAGE_S3_SECRET_ACCESS_KEY?.trim();
    const signedUrlTtlSeconds = process.env.ARTIFACT_STORAGE_S3_SIGNED_URL_TTL_SECONDS?.trim();
    const uploadSignedUrlTtlSeconds = process.env.ARTIFACT_STORAGE_S3_UPLOAD_SIGNED_URL_TTL_SECONDS?.trim();
    const downloadSignedUrlTtlSeconds = process.env.ARTIFACT_STORAGE_S3_DOWNLOAD_SIGNED_URL_TTL_SECONDS?.trim();
    const abortIncompleteMultipartDays = process.env.ARTIFACT_STORAGE_S3_ABORT_INCOMPLETE_MULTIPART_DAYS?.trim();

    if (!process.env.ARTIFACT_STORAGE_S3_BUCKET?.trim()) {
      errors.push("ARTIFACT_STORAGE_S3_BUCKET is required when ARTIFACT_STORAGE_DRIVER=s3.");
    }

    if (!process.env.ARTIFACT_STORAGE_S3_REGION?.trim()) {
      errors.push("ARTIFACT_STORAGE_S3_REGION is required when ARTIFACT_STORAGE_DRIVER=s3.");
    }

    if ((s3AccessKeyId && !s3SecretAccessKey) || (!s3AccessKeyId && s3SecretAccessKey)) {
      errors.push("ARTIFACT_STORAGE_S3_ACCESS_KEY_ID and ARTIFACT_STORAGE_S3_SECRET_ACCESS_KEY must be set together.");
    }

    for (const [envName, ttlValue] of [
      ["ARTIFACT_STORAGE_S3_SIGNED_URL_TTL_SECONDS", signedUrlTtlSeconds],
      ["ARTIFACT_STORAGE_S3_UPLOAD_SIGNED_URL_TTL_SECONDS", uploadSignedUrlTtlSeconds],
      ["ARTIFACT_STORAGE_S3_DOWNLOAD_SIGNED_URL_TTL_SECONDS", downloadSignedUrlTtlSeconds]
    ] as const) {
      if (!ttlValue) {
        continue;
      }

      const parsedSignedUrlTtlSeconds = Number.parseInt(ttlValue, 10);

      if (!Number.isFinite(parsedSignedUrlTtlSeconds) || parsedSignedUrlTtlSeconds <= 0 || parsedSignedUrlTtlSeconds > 3600) {
        errors.push(`${envName} must be an integer between 1 and 3600.`);
      }
    }

    if (abortIncompleteMultipartDays) {
      const parsedAbortIncompleteMultipartDays = Number.parseInt(abortIncompleteMultipartDays, 10);

      if (!Number.isFinite(parsedAbortIncompleteMultipartDays) || parsedAbortIncompleteMultipartDays <= 0) {
        errors.push("ARTIFACT_STORAGE_S3_ABORT_INCOMPLETE_MULTIPART_DAYS must be a positive integer.");
      }
    }

    if (process.env.ARTIFACT_STORAGE_S3_CORS_MAX_AGE_SECONDS?.trim()) {
      const parsedCorsMaxAgeSeconds = Number.parseInt(process.env.ARTIFACT_STORAGE_S3_CORS_MAX_AGE_SECONDS.trim(), 10);

      if (!Number.isFinite(parsedCorsMaxAgeSeconds) || parsedCorsMaxAgeSeconds <= 0 || parsedCorsMaxAgeSeconds > 86400) {
        errors.push("ARTIFACT_STORAGE_S3_CORS_MAX_AGE_SECONDS must be an integer between 1 and 86400.");
      }
    }
  }

  if (rawAppOrigin && !appOrigin) {
    errors.push("APP_ORIGIN must be a valid http(s) origin.");
  }

  if (rawPublicAppOrigin && !publicAppOrigin) {
    errors.push("NEXT_PUBLIC_APP_ORIGIN must be a valid http(s) origin.");
  }

  if (appOrigin && publicAppOrigin && appOrigin !== publicAppOrigin) {
    errors.push("APP_ORIGIN and NEXT_PUBLIC_APP_ORIGIN must match when both are set.");
  }

  if (mode === "preview" && !appOrigin && !publicAppOrigin) {
    warnings.push("Preview mode should set APP_ORIGIN so trusted write protections stay explicit.");
  }

  if (mode === "production") {
    if (!appOrigin) {
      errors.push("APP_ORIGIN is required in production mode.");
    } else if (!appOrigin.startsWith("https://")) {
      errors.push("APP_ORIGIN must use https in production mode.");
    }

    if (!databaseUrl) {
      errors.push("DATABASE_URL is required in production mode.");
    }

    if (databaseProvider === "sqlite") {
      const message = "Production mode does not allow SQLite/file-based DATABASE_URL by default. Finish P0-004 or set OMH_ALLOW_UNSAFE_SINGLE_NODE_PRODUCTION=true as a temporary escape hatch.";
      if (allowUnsafeSingleNodeProduction) {
        warnings.push(message);
      } else {
        errors.push(message);
      }
    }

    if (databaseProvider === "postgresql") {
      warnings.push("PostgreSQL mode requires provider-specific Prisma clients generated and a PostgreSQL-ready migration path before runtime switch.");

      if (!process.env.DIRECT_URL?.trim()) {
        warnings.push("DIRECT_URL is recommended for PostgreSQL production migrations so Prisma CLI can avoid pooled runtime connections.");
      }
    }

    if (
      artifactStorageDriver === "s3"
      && !process.env.ARTIFACT_STORAGE_S3_ALLOWED_ORIGINS?.trim()
      && !appOrigin
      && !publicAppOrigin
    ) {
      warnings.push("S3 direct upload needs bucket CORS origins. Set ARTIFACT_STORAGE_S3_ALLOWED_ORIGINS or APP_ORIGIN/NEXT_PUBLIC_APP_ORIGIN.");
    }

    if (artifactStorageDriver === "s3" && !process.env.ARTIFACT_STORAGE_S3_ABORT_INCOMPLETE_MULTIPART_DAYS?.trim()) {
      warnings.push("Declare ARTIFACT_STORAGE_S3_ABORT_INCOMPLETE_MULTIPART_DAYS and configure a bucket lifecycle rule to abort incomplete multipart uploads in production.");
    }

    if (artifactStorageDriver === "local") {
      const message = "Production mode does not allow local artifact storage by default. Finish P0-005 or set OMH_ALLOW_UNSAFE_SINGLE_NODE_PRODUCTION=true as a temporary escape hatch.";
      if (allowUnsafeSingleNodeProduction) {
        warnings.push(message);
      } else {
        errors.push(message);
      }
    }

    if (rateLimitProvider === "memory") {
      warnings.push("OMH_RATE_LIMIT_PROVIDER=memory is process-local only. Move to a shared backend before real multi-instance production.");
    }

    if (process.env.METRICS_PUBLIC_READ === "true") {
      warnings.push("METRICS_PUBLIC_READ=true exposes operational metrics publicly in production mode.");
    }

    if (process.env.LOG_LEVEL?.trim().toLowerCase() === "debug") {
      warnings.push("LOG_LEVEL=debug may leak excessive operational detail in production mode.");
    }
  }

  return {
    mode,
    errors,
    warnings,
    appOrigin: appOrigin || undefined,
    publicAppOrigin: publicAppOrigin || undefined,
    databaseDriver,
    databaseProvider,
    artifactStorageDriver,
    rateLimitProvider,
    allowUnsafeSingleNodeProduction
  };
}

function getValidationKey() {
  return JSON.stringify({
    nodeEnv: process.env.NODE_ENV || "",
    runtimeMode: process.env.OMH_RUNTIME_MODE || "",
    appOrigin: process.env.APP_ORIGIN || "",
    publicAppOrigin: process.env.NEXT_PUBLIC_APP_ORIGIN || "",
    databaseUrl: process.env.DATABASE_URL || "",
    databaseProvider: process.env.OMH_DATABASE_PROVIDER || "",
    artifactStorageDriver: process.env.ARTIFACT_STORAGE_DRIVER || "",
    allowUnsafeSingleNodeProduction: process.env.OMH_ALLOW_UNSAFE_SINGLE_NODE_PRODUCTION || "",
    metricsPublicRead: process.env.METRICS_PUBLIC_READ || "",
    logLevel: process.env.LOG_LEVEL || "",
    allowedOrigins: process.env.OMH_ALLOWED_ORIGINS || "",
    rateLimitProvider: process.env.OMH_RATE_LIMIT_PROVIDER || ""
  });
}

export function getRuntimeMode() {
  return normalizeRuntimeMode(process.env.OMH_RUNTIME_MODE) ?? getRuntimeModeFallback();
}

export function assertRuntimeEnvReady() {
  const validationKey = getValidationKey();

  if (cachedValidationKey === validationKey && cachedValidation) {
    if (cachedError) {
      throw cachedError;
    }

    return cachedValidation;
  }

  const validation = validateRuntimeEnvironment();

  cachedValidationKey = validationKey;
  cachedValidation = validation;
  cachedError = null;

  if (validation.warnings.length > 0) {
    logEvent("warn", "runtime.configuration_warning", {
      runtimeMode: validation.mode,
      warnings: validation.warnings,
      appOrigin: validation.appOrigin,
      publicAppOrigin: validation.publicAppOrigin,
      databaseDriver: validation.databaseDriver,
      databaseProvider: validation.databaseProvider,
      artifactStorageDriver: validation.artifactStorageDriver,
      rateLimitProvider: validation.rateLimitProvider,
      allowUnsafeSingleNodeProduction: validation.allowUnsafeSingleNodeProduction
    });
  }

  if (validation.errors.length > 0) {
    cachedError = new Error(`Invalid Open Model Hub runtime configuration:\n- ${validation.errors.join("\n- ")}`);

    logEvent("error", "runtime.configuration_invalid", {
      runtimeMode: validation.mode,
      errors: validation.errors,
      warnings: validation.warnings,
      appOrigin: validation.appOrigin,
      publicAppOrigin: validation.publicAppOrigin,
      databaseDriver: validation.databaseDriver,
      databaseProvider: validation.databaseProvider,
      artifactStorageDriver: validation.artifactStorageDriver,
      rateLimitProvider: validation.rateLimitProvider,
      allowUnsafeSingleNodeProduction: validation.allowUnsafeSingleNodeProduction
    });

    throw cachedError;
  }

  return validation;
}
