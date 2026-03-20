import "server-only";

import { createHash } from "crypto";

import { NextResponse } from "next/server";

import { buildTarArchive } from "@/lib/archive";

export type TextExportSpec = {
  format: string;
  extension: string;
  mediaType: string;
  body: string;
};

export type BinaryExportSpec = {
  format: string;
  extension: string;
  mediaType: string;
  body: Buffer;
};

type MaterializedExportMetadata = {
  fileStem: string;
  fileName: string;
  bytes: number;
  checksumSha256: string;
  etag: string;
};

export type MaterializedTextExport = TextExportSpec & MaterializedExportMetadata;
export type MaterializedBinaryExport = BinaryExportSpec & MaterializedExportMetadata;
export type MaterializedExportArtifact = MaterializedTextExport | MaterializedBinaryExport;

type ExportResponseOptions = {
  cacheControl?: string;
  contentDisposition?: "attachment" | "inline" | false;
  notModified?: boolean;
  headOnly?: boolean;
};

function buildEntityTag(checksumSha256: string) {
  return `"sha256-${checksumSha256}"`;
}

function buildChecksumSha256(body: string | Buffer) {
  return createHash("sha256").update(body).digest("hex");
}

function createExportHeaders(
  artifact: Pick<MaterializedExportArtifact, "mediaType" | "fileName" | "bytes" | "etag" | "checksumSha256" | "format">,
  input: Omit<ExportResponseOptions, "notModified" | "headOnly"> = {}
) {
  const headers: Record<string, string> = {
    "Content-Type": artifact.mediaType,
    "Content-Length": String(artifact.bytes),
    "Cache-Control": input.cacheControl || "no-store",
    ETag: artifact.etag,
    "X-Checksum-SHA256": artifact.checksumSha256,
    "X-Export-Format": artifact.format
  };

  if (input.contentDisposition !== false) {
    headers["Content-Disposition"] = `${input.contentDisposition || "attachment"}; filename="${artifact.fileName}"`;
  }

  return headers;
}

function createExportResponse(body: string | Buffer | null, artifact: MaterializedExportArtifact, input: ExportResponseOptions = {}) {
  const headers = createExportHeaders(artifact, input);

  if (input.notModified) {
    delete headers["Content-Length"];

    return new NextResponse(null, {
      status: 304,
      headers
    });
  }

  if (input.headOnly) {
    return new NextResponse(null, {
      headers
    });
  }

  return new NextResponse(body, {
    headers
  });
}

export function materializeTextExport(fileStem: string, spec: TextExportSpec): MaterializedTextExport {
  const checksumSha256 = buildChecksumSha256(spec.body);

  return {
    ...spec,
    fileStem,
    fileName: `${fileStem}.${spec.extension}`,
    bytes: Buffer.byteLength(spec.body),
    checksumSha256,
    etag: buildEntityTag(checksumSha256)
  };
}

export function materializeBinaryExport(fileStem: string, spec: BinaryExportSpec): MaterializedBinaryExport {
  const checksumSha256 = buildChecksumSha256(spec.body);

  return {
    ...spec,
    fileStem,
    fileName: `${fileStem}.${spec.extension}`,
    bytes: spec.body.byteLength,
    checksumSha256,
    etag: buildEntityTag(checksumSha256)
  };
}

export function buildExportManifest(input: {
  exportedAt?: string | null;
  fileStem: string;
  source: Record<string, unknown>;
  artifacts: MaterializedExportArtifact[];
  metadata?: Record<string, unknown>;
}) {
  return {
    version: 1,
    exportedAt: input.exportedAt ?? null,
    fileStem: input.fileStem,
    source: input.source,
    artifacts: input.artifacts.map((artifact) => ({
      format: artifact.format,
      fileName: artifact.fileName,
      mediaType: artifact.mediaType,
      bytes: artifact.bytes,
      checksumSha256: artifact.checksumSha256,
      etag: artifact.etag
    })),
    metadata: input.metadata || null
  };
}

function renderBundleReadme(fileStem: string, artifacts: MaterializedTextExport[]) {
  return [
    `# ${fileStem} export bundle`,
    "",
    "Portable tar package containing the export payload, human-readable handoff, and checksum manifest.",
    "",
    "## Included files",
    "",
    ...artifacts.map((artifact) => `- \`${artifact.fileName}\` (${artifact.format}, ${artifact.mediaType}, ${artifact.bytes} bytes)`),
    "",
    "Verify integrity with the embedded manifest before handing this bundle to downstream reviewers or operators."
  ].join("\n");
}

export function buildTarBundleExport(
  fileStem: string,
  artifacts: MaterializedTextExport[],
  input: {
    format?: string;
    extension?: string;
    rootDir?: string;
  } = {}
) {
  const rootDir = input.rootDir || fileStem;

  return materializeBinaryExport(fileStem, {
    format: input.format || "bundle",
    extension: input.extension || "bundle.tar",
    mediaType: "application/x-tar",
    body: buildTarArchive([
      {
        path: `${rootDir}/README.md`,
        content: renderBundleReadme(fileStem, artifacts)
      },
      ...artifacts.map((artifact) => ({
        path: `${rootDir}/${artifact.fileName}`,
        content: artifact.body
      }))
    ])
  });
}

export function createTextExportResponse(artifact: MaterializedTextExport, input: ExportResponseOptions = {}) {
  return createExportResponse(input.notModified || input.headOnly ? null : artifact.body, artifact, input);
}

export function createBinaryExportResponse(artifact: MaterializedBinaryExport, input: ExportResponseOptions = {}) {
  return createExportResponse(input.notModified || input.headOnly ? null : artifact.body, artifact, input);
}
