import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

function fail(message) {
  console.error(`✗ ${message}`);
  process.exit(1);
}

function normalizeOrigin(value) {
  if (!value) {
    return null;
  }

  try {
    const url = new URL(value.trim());

    if (url.protocol !== "http:" && url.protocol !== "https:") {
      return null;
    }

    return url.origin.toLowerCase();
  } catch {
    return null;
  }
}

function parseInteger(value, fallback, { min = 1, max = Number.MAX_SAFE_INTEGER } = {}) {
  const parsed = Number.parseInt((value || "").trim(), 10);

  if (!Number.isFinite(parsed)) {
    return fallback;
  }

  return Math.min(Math.max(parsed, min), max);
}

function parseArgs(argv) {
  const result = {
    outDir: null,
    stdout: false
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];

    if (arg === "--stdout") {
      result.stdout = true;
      continue;
    }

    if (arg === "--out-dir") {
      result.outDir = argv[index + 1] || null;
      index += 1;
      continue;
    }
  }

  return result;
}

const args = parseArgs(process.argv.slice(2));
const sharedSignedUrlTtlSeconds = parseInteger(process.env.ARTIFACT_STORAGE_S3_SIGNED_URL_TTL_SECONDS, 300, { min: 1, max: 3600 });
const uploadSignedUrlTtlSeconds = parseInteger(process.env.ARTIFACT_STORAGE_S3_UPLOAD_SIGNED_URL_TTL_SECONDS, sharedSignedUrlTtlSeconds, { min: 1, max: 3600 });
const downloadSignedUrlTtlSeconds = parseInteger(process.env.ARTIFACT_STORAGE_S3_DOWNLOAD_SIGNED_URL_TTL_SECONDS, sharedSignedUrlTtlSeconds, { min: 1, max: 3600 });
const abortIncompleteMultipartDays = parseInteger(process.env.ARTIFACT_STORAGE_S3_ABORT_INCOMPLETE_MULTIPART_DAYS, 3, { min: 1, max: 3650 });
const corsMaxAgeSeconds = parseInteger(process.env.ARTIFACT_STORAGE_S3_CORS_MAX_AGE_SECONDS, 300, { min: 1, max: 86400 });
const prefix = (process.env.ARTIFACT_STORAGE_S3_PREFIX || "").trim().replace(/^\/+/, "").replace(/\/+$/, "");
const configuredOrigins = (process.env.ARTIFACT_STORAGE_S3_ALLOWED_ORIGINS || "")
  .split(",")
  .map((entry) => normalizeOrigin(entry))
  .filter(Boolean);
const fallbackOrigins = [
  normalizeOrigin(process.env.APP_ORIGIN),
  normalizeOrigin(process.env.NEXT_PUBLIC_APP_ORIGIN)
].filter(Boolean);
const allowedOrigins = [...new Set(configuredOrigins.length > 0 ? configuredOrigins : fallbackOrigins)];

if (!process.env.ARTIFACT_STORAGE_S3_BUCKET?.trim()) {
  fail("ARTIFACT_STORAGE_S3_BUCKET is required to render bucket configuration.");
}

if (!process.env.ARTIFACT_STORAGE_S3_REGION?.trim()) {
  fail("ARTIFACT_STORAGE_S3_REGION is required to render bucket configuration.");
}

if (allowedOrigins.length === 0) {
  fail("Set ARTIFACT_STORAGE_S3_ALLOWED_ORIGINS or APP_ORIGIN/NEXT_PUBLIC_APP_ORIGIN before rendering bucket CORS config.");
}

const corsConfiguration = {
  CORSRules: [
    {
      ID: "omh-artifact-browser-direct-upload",
      AllowedOrigins: allowedOrigins,
      AllowedMethods: ["GET", "HEAD", "PUT"],
      AllowedHeaders: ["*"],
      ExposeHeaders: [
        "ETag",
        "etag",
        "x-amz-request-id",
        "x-amz-id-2",
        "x-amz-meta-checksum_sha256",
        "content-length",
        "content-type",
        "last-modified"
      ],
      MaxAgeSeconds: corsMaxAgeSeconds
    }
  ]
};

const lifecycleRule = {
  ID: "omh-abort-incomplete-multipart-uploads",
  Status: "Enabled",
  AbortIncompleteMultipartUpload: {
    DaysAfterInitiation: abortIncompleteMultipartDays
  }
};

if (prefix) {
  lifecycleRule.Filter = {
    Prefix: `${prefix}/`
  };
}

const lifecycleConfiguration = {
  Rules: [lifecycleRule]
};

const summary = {
  bucket: process.env.ARTIFACT_STORAGE_S3_BUCKET.trim(),
  region: process.env.ARTIFACT_STORAGE_S3_REGION.trim(),
  prefix: prefix || null,
  allowedOrigins,
  uploadSignedUrlTtlSeconds,
  downloadSignedUrlTtlSeconds,
  abortIncompleteMultipartDays,
  corsMaxAgeSeconds
};

if (args.stdout) {
  console.log(JSON.stringify({ summary, corsConfiguration, lifecycleConfiguration }, null, 2));
  process.exit(0);
}

const outDir = path.resolve(process.cwd(), args.outDir || "tmp/s3-bucket-config");
await mkdir(outDir, { recursive: true });
await writeFile(path.join(outDir, "summary.json"), `${JSON.stringify(summary, null, 2)}\n`);
await writeFile(path.join(outDir, "cors.json"), `${JSON.stringify(corsConfiguration, null, 2)}\n`);
await writeFile(path.join(outDir, "lifecycle.json"), `${JSON.stringify(lifecycleConfiguration, null, 2)}\n`);

console.log(`✓ rendered S3 bucket config into ${outDir}`);
console.log(`  - ${path.join(outDir, "summary.json")}`);
console.log(`  - ${path.join(outDir, "cors.json")}`);
console.log(`  - ${path.join(outDir, "lifecycle.json")}`);
