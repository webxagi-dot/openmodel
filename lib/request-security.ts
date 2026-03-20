import "server-only";

import { getAuditRequestContext, recordAuditEventSafely } from "@/lib/audit";
import { createNoStoreJsonResponse } from "@/lib/http-responses";
import { logEvent } from "@/lib/logger";

const UNSAFE_HTTP_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);
const LOOPBACK_HOSTNAMES = new Set(["localhost", "127.0.0.1", "[::1]"]);

type EnforceTrustedWriteOptions = {
  allowMissingHeadersInDev?: boolean;
  allowedOrigins?: string[];
};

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

function parseConfiguredOrigins(value?: string | null) {
  return (value || "")
    .split(",")
    .map((entry) => normalizeOrigin(entry.trim()))
    .filter((entry): entry is string => Boolean(entry));
}

function isLoopbackOrigin(origin: string) {
  try {
    const hostname = new URL(origin).hostname;
    return LOOPBACK_HOSTNAMES.has(hostname);
  } catch {
    return false;
  }
}

function getAllowedOrigins(request: Request, options: EnforceTrustedWriteOptions) {
  const allowedOrigins = new Set<string>();
  const requestOrigin = normalizeOrigin(request.url);

  if (requestOrigin) {
    allowedOrigins.add(requestOrigin);
  }

  for (const origin of parseConfiguredOrigins(process.env.OMH_ALLOWED_ORIGINS)) {
    allowedOrigins.add(origin);
  }

  for (const origin of parseConfiguredOrigins(process.env.APP_ORIGIN)) {
    allowedOrigins.add(origin);
  }

  for (const origin of parseConfiguredOrigins(process.env.NEXT_PUBLIC_APP_ORIGIN)) {
    allowedOrigins.add(origin);
  }

  for (const origin of (options.allowedOrigins || [])
    .map((entry) => normalizeOrigin(entry))
    .filter((entry): entry is string => Boolean(entry))) {
    allowedOrigins.add(origin);
  }

  return allowedOrigins;
}

function getSourceOrigin(request: Request) {
  return normalizeOrigin(request.headers.get("origin")) || normalizeOrigin(request.headers.get("referer"));
}

async function denyTrustedWriteRequest(
  request: Request,
  reason: string,
  details: Record<string, unknown> = {}
) {
  const auditContext = getAuditRequestContext(request);
  const pathname = new URL(request.url).pathname;
  const secFetchSite = request.headers.get("sec-fetch-site")?.trim() || undefined;
  const metadata = {
    pathname,
    method: request.method,
    reason,
    secFetchSite,
    ...details
  };

  logEvent("warn", "security.untrusted_write_request", {
    requestId: auditContext.requestId,
    ...metadata
  });

  await recordAuditEventSafely({
    action: "security.untrusted_write_request_blocked",
    category: "security",
    summary: `Blocked untrusted ${request.method} request to ${pathname}.`,
    targetType: "route",
    targetId: pathname,
    targetLabel: pathname,
    ...auditContext,
    metadata
  });

  return createNoStoreJsonResponse(
    request,
    {
      error: "Untrusted request origin",
      code: "untrusted_request_origin"
    },
    { status: 403 }
  );
}

export async function enforceTrustedWriteRequest(
  request: Request,
  options: EnforceTrustedWriteOptions = {}
) {
  if (!UNSAFE_HTTP_METHODS.has(request.method.toUpperCase())) {
    return null;
  }

  const secFetchSite = request.headers.get("sec-fetch-site")?.trim().toLowerCase() || null;
  const sourceOrigin = getSourceOrigin(request);
  const allowedOrigins = getAllowedOrigins(request, options);
  const allowMissingHeadersInDev = options.allowMissingHeadersInDev ?? process.env.NODE_ENV !== "production";

  if (secFetchSite === "cross-site") {
    return denyTrustedWriteRequest(request, "cross_site_fetch_metadata", {
      sourceOrigin,
      allowedOrigins: Array.from(allowedOrigins)
    });
  }

  if (sourceOrigin) {
    if (allowedOrigins.has(sourceOrigin)) {
      return null;
    }

    if (
      allowMissingHeadersInDev
      && isLoopbackOrigin(sourceOrigin)
      && Array.from(allowedOrigins).some((origin) => isLoopbackOrigin(origin))
    ) {
      return null;
    }

    return denyTrustedWriteRequest(request, "origin_mismatch", {
      sourceOrigin,
      allowedOrigins: Array.from(allowedOrigins)
    });
  }

  if (secFetchSite === "same-origin" || secFetchSite === "same-site" || secFetchSite === "none") {
    return null;
  }

  if (allowMissingHeadersInDev && Array.from(allowedOrigins).some((origin) => isLoopbackOrigin(origin))) {
    return null;
  }

  return denyTrustedWriteRequest(request, "missing_request_source", {
    allowedOrigins: Array.from(allowedOrigins)
  });
}
