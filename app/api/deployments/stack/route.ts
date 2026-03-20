import {
  buildDeploymentStackArchive,
  getDeploymentStackFileStem,
  renderDeploymentStackMarkdown
} from "@/lib/deployment-exports";
import { getDeploymentStackBlueprint } from "@/lib/deployments";
import {
  buildExportManifest,
  createBinaryExportResponse,
  createTextExportResponse,
  materializeBinaryExport,
  materializeTextExport
} from "@/lib/export-artifacts";
import { isRequestFresh } from "@/lib/http-cache";
import { createMethodAwareJsonResponse } from "@/lib/http-responses";
import { logApiRequest } from "@/lib/logger";
import { recordApiRequestMetric } from "@/lib/metrics";

const deploymentExportCacheControl = "public, max-age=300, stale-while-revalidate=600";

function getRequestedFormat(request: Request) {
  const format = new URL(request.url).searchParams.get("format")?.trim().toLowerCase() || "json";

  if (format === "markdown") {
    return "markdown";
  }

  if (format === "tar" || format === "bundle") {
    return "tar";
  }

  if (format === "manifest") {
    return "manifest";
  }

  return "json";
}

async function handleRequest(request: Request) {
  const startedAt = Date.now();
  const method = request.method || "GET";
  const headOnly = method === "HEAD";
  const requestId = request.headers.get("x-request-id")?.trim() || undefined;
  const { searchParams } = new URL(request.url);
  const modelSlug = searchParams.get("model")?.trim();

  if (!modelSlug) {
    const durationMs = Date.now() - startedAt;

    recordApiRequestMetric({
      route: "/api/deployments/stack",
      method,
      status: 400,
      durationMs
    });
    logApiRequest({
      route: "/api/deployments/stack",
      method,
      status: 400,
      durationMs,
      requestId,
      result: "missing_model"
    });
    return createMethodAwareJsonResponse(request, { error: "model is required" }, { status: 400 });
  }

  const blueprint = await getDeploymentStackBlueprint({
    modelSlug,
    modelPresetId: searchParams.get("modelPreset"),
    skillSlug: searchParams.get("skill"),
    skillPresetId: searchParams.get("skillPreset")
  });

  if (!blueprint) {
    const durationMs = Date.now() - startedAt;

    recordApiRequestMetric({
      route: "/api/deployments/stack",
      method,
      status: 404,
      durationMs
    });
    logApiRequest({
      route: "/api/deployments/stack",
      method,
      status: 404,
      durationMs,
      requestId,
      result: "not_found"
    });
    return createMethodAwareJsonResponse(request, { error: "Deployment stack blueprint not found" }, { status: 404 });
  }

  const format = getRequestedFormat(request);
  const fileStem = getDeploymentStackFileStem(blueprint);
  const jsonArtifact = materializeTextExport(fileStem, {
    format: "json",
    extension: "json",
    mediaType: "application/json; charset=utf-8",
    body: JSON.stringify(blueprint, null, 2)
  });
  const markdownArtifact = materializeTextExport(fileStem, {
    format: "markdown",
    extension: "md",
    mediaType: "text/markdown; charset=utf-8",
    body: renderDeploymentStackMarkdown(blueprint)
  });
  const tarArtifact = materializeBinaryExport(fileStem, {
    format: "tar",
    extension: "tar",
    mediaType: "application/x-tar",
    body: buildDeploymentStackArchive(blueprint)
  });
  const manifestArtifact = materializeTextExport(fileStem, {
    format: "manifest",
    extension: "manifest.json",
    mediaType: "application/json; charset=utf-8",
    body: JSON.stringify(
      buildExportManifest({
        exportedAt: null,
        fileStem,
        source: {
          type: "deployment_stack_export",
          apiPath: blueprint.apiPath,
          endpointBase: blueprint.endpointBase,
          modelSlug: blueprint.model.slug,
          modelPresetId: blueprint.model.presetId,
          skillSlug: blueprint.skill?.slug || null,
          skillPresetId: blueprint.skill?.presetId || null
        },
        artifacts: [jsonArtifact, markdownArtifact, tarArtifact],
        metadata: {
          title: blueprint.title,
          targetAdapterCount: blueprint.targetAdapters.length,
          manifestCount: blueprint.manifests.length,
          preflightCheckCount: blueprint.preflightChecks.length,
          healthcheckCount: blueprint.healthchecks.length
        }
      }),
      null,
      2
    )
  });
  const selectedArtifact =
    format === "markdown" ? markdownArtifact : format === "manifest" ? manifestArtifact : format === "tar" ? tarArtifact : jsonArtifact;
  const notModified = isRequestFresh(request, selectedArtifact.etag);
  const status = notModified ? 304 : 200;
  const durationMs = Date.now() - startedAt;

  recordApiRequestMetric({
    route: "/api/deployments/stack",
    method,
    status,
    durationMs
  });
  logApiRequest({
    route: "/api/deployments/stack",
    method,
    status,
    durationMs,
    requestId,
    result: notModified ? `${format}_not_modified` : headOnly ? `${format}_head` : format
  });

  if (format === "markdown") {
    return createTextExportResponse(markdownArtifact, {
      cacheControl: deploymentExportCacheControl,
      notModified,
      headOnly
    });
  }

  if (format === "tar") {
    return createBinaryExportResponse(tarArtifact, {
      cacheControl: deploymentExportCacheControl,
      notModified,
      headOnly
    });
  }

  if (format === "manifest") {
    return createTextExportResponse(manifestArtifact, {
      cacheControl: deploymentExportCacheControl,
      notModified,
      headOnly
    });
  }

  return createTextExportResponse(jsonArtifact, {
    cacheControl: deploymentExportCacheControl,
    contentDisposition: false,
    notModified,
    headOnly
  });
}

export async function GET(request: Request) {
  return handleRequest(request);
}

export async function HEAD(request: Request) {
  return handleRequest(request);
}
