import {
  AbortMultipartUploadCommand,
  CompleteMultipartUploadCommand,
  CreateMultipartUploadCommand,
  GetObjectCommand,
  HeadBucketCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
  UploadPartCommand
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { createHash } from "crypto";
import { constants } from "fs";
import { access, mkdir, readFile, stat, writeFile } from "fs/promises";
import path from "path";

export type ArtifactStorageDriver = "local" | "s3";

export type ArtifactFileStat = {
  size: number;
  updatedAt?: Date | null;
  etag?: string | null;
};

export type ArtifactStorageProbeResult = {
  status: "up" | "down";
};

export type ArtifactMultipartUploadPartPlan = {
  partNumber: number;
  byteOffset: number;
  contentLength: number;
  url: string;
};

export type ArtifactMultipartUploadPlan = {
  storagePath: string;
  uploadId: string;
  partSizeBytes: number;
  expiresInSeconds: number;
  parts: ArtifactMultipartUploadPartPlan[];
};

type LocalArtifactStorageConfig = {
  driver: "local";
  root: string;
};

type S3ArtifactStorageConfig = {
  driver: "s3";
  bucket: string;
  region: string;
  endpoint?: string;
  accessKeyId?: string;
  secretAccessKey?: string;
  forcePathStyle: boolean;
  prefix: string;
  uploadSignedUrlTtlSeconds: number;
  downloadSignedUrlTtlSeconds: number;
  abortIncompleteMultipartDays?: number;
};

export type ArtifactStorageConfig = LocalArtifactStorageConfig | S3ArtifactStorageConfig;

type PersistArtifactFileInput = {
  artifactId: string;
  submissionId: string;
  fileName: string;
  bytes: Buffer;
  mimeType?: string | null;
};

type CreateMultipartArtifactUploadInput = {
  artifactId: string;
  submissionId: string;
  fileName: string;
  sizeBytes: number;
  mimeType?: string | null;
  checksumSha256?: string | null;
  partSizeBytes: number;
};

type CompleteMultipartArtifactUploadInput = {
  storagePath: string;
  uploadId: string;
  parts: Array<{
    partNumber: number;
    eTag: string;
  }>;
};

type AbortMultipartArtifactUploadInput = {
  storagePath: string;
  uploadId: string;
};

let cachedS3ClientKey: string | null = null;
let cachedS3Client: S3Client | null = null;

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

function resolveSignedUrlTtlSeconds(value: string | null | undefined, fallback: number) {
  const parsed = Number.parseInt(value?.trim() || "", 10);

  if (!Number.isFinite(parsed) || parsed <= 0) {
    return fallback;
  }

  return Math.min(parsed, 3600);
}

function parseAbortIncompleteMultipartDays(value?: string | null) {
  const parsed = Number.parseInt(value?.trim() || "", 10);

  if (!Number.isFinite(parsed) || parsed <= 0) {
    return undefined;
  }

  return parsed;
}

function getStorageDriver(): ArtifactStorageDriver {
  const driver = process.env.ARTIFACT_STORAGE_DRIVER?.trim().toLowerCase() || "local";

  if (driver !== "local" && driver !== "s3") {
    throw new Error(`Unsupported artifact storage driver: ${driver}`);
  }

  return driver;
}

function getStorageRoot() {
  const configuredRoot = process.env.ARTIFACT_STORAGE_ROOT?.trim();

  if (!configuredRoot) {
    return path.join(process.cwd(), "storage", "artifacts");
  }

  return path.isAbsolute(configuredRoot)
    ? configuredRoot
    : path.join(process.cwd(), configuredRoot);
}

function normalizeS3Prefix(value?: string | null) {
  return (value || "")
    .trim()
    .replace(/^\/+/, "")
    .replace(/\/+$/, "");
}

function getS3StorageConfig(): S3ArtifactStorageConfig {
  const bucket = process.env.ARTIFACT_STORAGE_S3_BUCKET?.trim();
  const region = process.env.ARTIFACT_STORAGE_S3_REGION?.trim();

  if (!bucket) {
    throw new Error("ARTIFACT_STORAGE_S3_BUCKET is required when ARTIFACT_STORAGE_DRIVER=s3");
  }

  if (!region) {
    throw new Error("ARTIFACT_STORAGE_S3_REGION is required when ARTIFACT_STORAGE_DRIVER=s3");
  }

  const sharedSignedUrlTtlSeconds = resolveSignedUrlTtlSeconds(
    process.env.ARTIFACT_STORAGE_S3_SIGNED_URL_TTL_SECONDS,
    300
  );

  return {
    driver: "s3",
    bucket,
    region,
    endpoint: process.env.ARTIFACT_STORAGE_S3_ENDPOINT?.trim() || undefined,
    accessKeyId: process.env.ARTIFACT_STORAGE_S3_ACCESS_KEY_ID?.trim() || undefined,
    secretAccessKey: process.env.ARTIFACT_STORAGE_S3_SECRET_ACCESS_KEY?.trim() || undefined,
    forcePathStyle: parseBooleanFlag(process.env.ARTIFACT_STORAGE_S3_FORCE_PATH_STYLE),
    prefix: normalizeS3Prefix(process.env.ARTIFACT_STORAGE_S3_PREFIX),
    uploadSignedUrlTtlSeconds: resolveSignedUrlTtlSeconds(
      process.env.ARTIFACT_STORAGE_S3_UPLOAD_SIGNED_URL_TTL_SECONDS,
      sharedSignedUrlTtlSeconds
    ),
    downloadSignedUrlTtlSeconds: resolveSignedUrlTtlSeconds(
      process.env.ARTIFACT_STORAGE_S3_DOWNLOAD_SIGNED_URL_TTL_SECONDS,
      sharedSignedUrlTtlSeconds
    ),
    abortIncompleteMultipartDays: parseAbortIncompleteMultipartDays(
      process.env.ARTIFACT_STORAGE_S3_ABORT_INCOMPLETE_MULTIPART_DAYS
    )
  };
}

function buildS3ClientKey(config: S3ArtifactStorageConfig) {
  return JSON.stringify({
    bucket: config.bucket,
    region: config.region,
    endpoint: config.endpoint || "",
    accessKeyId: config.accessKeyId || "",
    forcePathStyle: config.forcePathStyle
  });
}

function getS3Client(config: S3ArtifactStorageConfig) {
  const cacheKey = buildS3ClientKey(config);

  if (cachedS3Client && cachedS3ClientKey === cacheKey) {
    return cachedS3Client;
  }

  cachedS3ClientKey = cacheKey;
  cachedS3Client = new S3Client({
    region: config.region,
    ...(config.endpoint ? { endpoint: config.endpoint } : {}),
    ...(config.forcePathStyle ? { forcePathStyle: true } : {}),
    ...(config.accessKeyId && config.secretAccessKey
      ? {
          credentials: {
            accessKeyId: config.accessKeyId,
            secretAccessKey: config.secretAccessKey
          }
        }
      : {})
  });

  return cachedS3Client;
}

function normalizeStoragePath(storagePath: string) {
  const normalized = path.posix.normalize(storagePath.replaceAll("\\", "/"));

  if (!normalized || normalized === "." || normalized.startsWith("../")) {
    throw new Error("Invalid artifact storage path");
  }

  return normalized;
}

function buildS3ObjectKey(storagePath: string, prefix: string) {
  const normalizedStoragePath = normalizeStoragePath(storagePath);
  return prefix ? `${prefix}/${normalizedStoragePath}` : normalizedStoragePath;
}

function createArtifactStorageNotFoundError(message = "Artifact file is missing") {
  const error = new Error(message) as NodeJS.ErrnoException;
  error.code = "ENOENT";
  return error;
}

function isS3NotFoundError(error: unknown) {
  if (!error || typeof error !== "object") {
    return false;
  }

  const candidate = error as { name?: string; Code?: string; code?: string; $metadata?: { httpStatusCode?: number } };
  return candidate.name === "NoSuchKey"
    || candidate.name === "NotFound"
    || candidate.Code === "NoSuchKey"
    || candidate.code === "NoSuchKey"
    || candidate.$metadata?.httpStatusCode === 404;
}

function normalizeArtifactStorageError(error: unknown) {
  if (isS3NotFoundError(error)) {
    return createArtifactStorageNotFoundError();
  }

  return error;
}

function buildArtifactObjectMetadata(input: {
  fileName: string;
  checksumSha256?: string | null;
}) {
  return {
    original_file_name: sanitizeFileName(input.fileName),
    ...(input.checksumSha256 ? { checksum_sha256: input.checksumSha256 } : {})
  };
}

export function getArtifactStorageConfig(): ArtifactStorageConfig {
  const driver = getStorageDriver();

  switch (driver) {
    case "s3":
      return getS3StorageConfig();
    case "local":
    default:
      return {
        driver,
        root: getStorageRoot()
      };
  }
}

export function computeArtifactChecksum(bytes: Buffer) {
  return createHash("sha256").update(bytes).digest("hex");
}

export function buildArtifactEntityTag(checksumSha256?: string | null) {
  return checksumSha256 ? `"sha256-${checksumSha256}"` : undefined;
}

export function sanitizeFileName(fileName: string) {
  const baseName = path.basename(fileName).trim() || "artifact.bin";
  return baseName.replace(/[^a-zA-Z0-9._-]+/g, "-").replace(/-+/g, "-");
}

export function buildArtifactStoragePath(input: Pick<PersistArtifactFileInput, "artifactId" | "submissionId" | "fileName">) {
  const safeFileName = sanitizeFileName(input.fileName);
  return normalizeStoragePath(path.posix.join(input.submissionId, `${input.artifactId}-${safeFileName}`));
}

export async function persistArtifactFile(input: PersistArtifactFileInput) {
  const config = getArtifactStorageConfig();
  const storagePath = buildArtifactStoragePath(input);
  const checksumSha256 = computeArtifactChecksum(input.bytes);

  switch (config.driver) {
    case "local": {
      const absolutePath = resolveStoragePath(storagePath, config.root);
      await mkdir(path.dirname(absolutePath), { recursive: true });
      await writeFile(absolutePath, input.bytes);
      break;
    }
    case "s3": {
      await getS3Client(config).send(new PutObjectCommand({
        Bucket: config.bucket,
        Key: buildS3ObjectKey(storagePath, config.prefix),
        Body: input.bytes,
        ...(input.mimeType ? { ContentType: input.mimeType } : {}),
        Metadata: buildArtifactObjectMetadata({
          fileName: input.fileName,
          checksumSha256
        })
      }));
      break;
    }
  }

  return {
    storagePath,
    checksumSha256
  };
}

export async function createMultipartArtifactUpload(input: CreateMultipartArtifactUploadInput): Promise<ArtifactMultipartUploadPlan | null> {
  const config = getArtifactStorageConfig();

  if (config.driver !== "s3") {
    return null;
  }

  const storagePath = buildArtifactStoragePath(input);
  const key = buildS3ObjectKey(storagePath, config.prefix);
  const client = getS3Client(config);
  const createdUpload = await client.send(new CreateMultipartUploadCommand({
    Bucket: config.bucket,
    Key: key,
    ...(input.mimeType ? { ContentType: input.mimeType } : {}),
    Metadata: buildArtifactObjectMetadata({
      fileName: input.fileName,
      checksumSha256: input.checksumSha256
    })
  }));

  if (!createdUpload.UploadId) {
    throw new Error("Unable to initialize multipart artifact upload");
  }

  const partCount = Math.max(1, Math.ceil(input.sizeBytes / input.partSizeBytes));
  const parts = await Promise.all(
    Array.from({ length: partCount }, async (_, index) => {
      const partNumber = index + 1;
      const byteOffset = index * input.partSizeBytes;
      const contentLength = Math.min(input.sizeBytes - byteOffset, input.partSizeBytes);
      const url = await getSignedUrl(
        client,
        new UploadPartCommand({
          Bucket: config.bucket,
          Key: key,
          UploadId: createdUpload.UploadId,
          PartNumber: partNumber
        }),
        {
          expiresIn: config.uploadSignedUrlTtlSeconds
        }
      );

      return {
        partNumber,
        byteOffset,
        contentLength,
        url
      };
    })
  );

  return {
    storagePath,
    uploadId: createdUpload.UploadId,
    partSizeBytes: input.partSizeBytes,
    expiresInSeconds: config.uploadSignedUrlTtlSeconds,
    parts
  };
}

export async function completeMultipartArtifactUpload(input: CompleteMultipartArtifactUploadInput) {
  const config = getArtifactStorageConfig();

  if (config.driver !== "s3") {
    throw new Error("Multipart artifact completion requires ARTIFACT_STORAGE_DRIVER=s3");
  }

  await getS3Client(config).send(new CompleteMultipartUploadCommand({
    Bucket: config.bucket,
    Key: buildS3ObjectKey(input.storagePath, config.prefix),
    UploadId: input.uploadId,
    MultipartUpload: {
      Parts: [...input.parts]
        .sort((left, right) => left.partNumber - right.partNumber)
        .map((part) => ({
          ETag: part.eTag,
          PartNumber: part.partNumber
        }))
    }
  }));
}

export async function abortMultipartArtifactUpload(input: AbortMultipartArtifactUploadInput) {
  const config = getArtifactStorageConfig();

  if (config.driver !== "s3") {
    throw new Error("Multipart artifact abort requires ARTIFACT_STORAGE_DRIVER=s3");
  }

  await getS3Client(config).send(new AbortMultipartUploadCommand({
    Bucket: config.bucket,
    Key: buildS3ObjectKey(input.storagePath, config.prefix),
    UploadId: input.uploadId
  }));
}

export async function readArtifactFile(storagePath: string) {
  const config = getArtifactStorageConfig();

  switch (config.driver) {
    case "local":
      return readFile(resolveStoragePath(storagePath, config.root));
    case "s3": {
      try {
        const response = await getS3Client(config).send(new GetObjectCommand({
          Bucket: config.bucket,
          Key: buildS3ObjectKey(storagePath, config.prefix)
        }));
        const bytes = response.Body ? await response.Body.transformToByteArray() : new Uint8Array();
        return Buffer.from(bytes);
      } catch (error) {
        throw normalizeArtifactStorageError(error);
      }
    }
  }
}

export async function statArtifactFile(storagePath: string): Promise<ArtifactFileStat> {
  const config = getArtifactStorageConfig();

  switch (config.driver) {
    case "local": {
      const file = await stat(resolveStoragePath(storagePath, config.root));
      return {
        size: file.size,
        updatedAt: file.mtime
      };
    }
    case "s3": {
      try {
        const response = await getS3Client(config).send(new HeadObjectCommand({
          Bucket: config.bucket,
          Key: buildS3ObjectKey(storagePath, config.prefix)
        }));
        return {
          size: response.ContentLength ?? 0,
          updatedAt: response.LastModified ?? null,
          etag: response.ETag ?? null
        };
      } catch (error) {
        throw normalizeArtifactStorageError(error);
      }
    }
  }
}

export async function getSignedArtifactReadUrl(input: {
  storagePath: string;
  fileName?: string | null;
  mimeType?: string | null;
  expiresInSeconds?: number;
}) {
  const config = getArtifactStorageConfig();

  if (config.driver !== "s3") {
    return null;
  }

  return getSignedUrl(
    getS3Client(config),
    new GetObjectCommand({
      Bucket: config.bucket,
      Key: buildS3ObjectKey(input.storagePath, config.prefix),
      ...(input.mimeType ? { ResponseContentType: input.mimeType } : {}),
      ...(input.fileName
        ? { ResponseContentDisposition: `attachment; filename="${sanitizeFileName(input.fileName)}"` }
        : {})
    }),
    {
      expiresIn: input.expiresInSeconds ?? config.downloadSignedUrlTtlSeconds
    }
  );
}

export async function probeArtifactStorage(): Promise<ArtifactStorageProbeResult> {
  const config = getArtifactStorageConfig();

  switch (config.driver) {
    case "local":
      await mkdir(config.root, { recursive: true });
      await access(config.root, constants.R_OK | constants.W_OK);
      return { status: "up" };
    case "s3":
      await getS3Client(config).send(new HeadBucketCommand({ Bucket: config.bucket }));
      return { status: "up" };
  }
}

export function resolveStoragePath(storagePath: string, storageRoot = getStorageRoot()) {
  const normalized = normalizeStoragePath(storagePath);
  const absoluteRoot = path.resolve(storageRoot);
  const absolutePath = path.resolve(absoluteRoot, normalized);

  if (absolutePath !== absoluteRoot && !absolutePath.startsWith(`${absoluteRoot}${path.sep}`)) {
    throw new Error("Invalid artifact storage path");
  }

  return absolutePath;
}
