import { createHash } from "node:crypto";

import { NextResponse } from "next/server";

import { isRequestFresh } from "@/lib/http-cache";

const JSON_ENCODER = new TextEncoder();

export const PUBLIC_JSON_CACHE_CONTROL = "public, max-age=0, must-revalidate";
export const PUBLIC_JSON_CDN_CACHE_CONTROL = "public, s-maxage=60, stale-while-revalidate=300";
export const PUBLIC_JSON_VERCEL_CDN_CACHE_CONTROL = "public, s-maxage=60, stale-while-revalidate=300";
export const NO_STORE_CACHE_CONTROL = "no-store";

type MethodAwareResponseInit = ResponseInit & {
  cacheControl?: string;
  cdnCacheControl?: string;
  vercelCdnCacheControl?: string;
  vary?: string | string[];
};

type MethodAwareBody = string | Uint8Array | ArrayBuffer;

function serializeJsonBody(body: unknown) {
  return JSON.stringify(body) ?? "null";
}

function getBodyByteLength(body: MethodAwareBody) {
  if (typeof body === "string") {
    return JSON_ENCODER.encode(body).byteLength;
  }

  if (body instanceof ArrayBuffer) {
    return body.byteLength;
  }

  return body.byteLength;
}

function createJsonEntityTag(serializedBody: string) {
  const digest = createHash("sha256").update(serializedBody).digest("base64url");
  return `"sha256-${digest}"`;
}

function appendVaryHeader(headers: Headers, vary: string | string[] | undefined) {
  if (!vary) {
    return;
  }

  const values = Array.isArray(vary) ? vary : [vary];
  const current = headers.get("Vary");
  const mergedValues = new Set(
    [
      ...(current
        ? current
            .split(",")
            .map((value) => value.trim())
            .filter(Boolean)
        : []),
      ...values.map((value) => value.trim()).filter(Boolean)
    ].map((value) => value.toLowerCase())
  );

  if (mergedValues.size > 0) {
    headers.set("Vary", Array.from(mergedValues).join(", "));
  }
}

function buildMethodAwareHeaders(init: MethodAwareResponseInit) {
  const headers = new Headers(init.headers);

  if (init.cacheControl && !headers.has("Cache-Control")) {
    headers.set("Cache-Control", init.cacheControl);
  }

  const cdnCacheControl = init.cdnCacheControl
    ?? (init.cacheControl === PUBLIC_JSON_CACHE_CONTROL ? PUBLIC_JSON_CDN_CACHE_CONTROL : undefined);
  const vercelCdnCacheControl = init.vercelCdnCacheControl
    ?? (init.cacheControl === PUBLIC_JSON_CACHE_CONTROL ? PUBLIC_JSON_VERCEL_CDN_CACHE_CONTROL : undefined);

  if (cdnCacheControl && !headers.has("CDN-Cache-Control")) {
    headers.set("CDN-Cache-Control", cdnCacheControl);
  }

  if (vercelCdnCacheControl && !headers.has("Vercel-CDN-Cache-Control")) {
    headers.set("Vercel-CDN-Cache-Control", vercelCdnCacheControl);
  }

  appendVaryHeader(headers, init.vary);

  return headers;
}

export function createMethodAwareResponse(
  request: Request,
  body: MethodAwareBody,
  init: MethodAwareResponseInit = {}
) {
  const {
    cacheControl: _cacheControl,
    cdnCacheControl: _cdnCacheControl,
    vercelCdnCacheControl: _vercelCdnCacheControl,
    vary: _vary,
    ...responseInit
  } = init;
  const headers = buildMethodAwareHeaders(init);

  if (request.method === "HEAD" && !headers.has("Content-Length")) {
    headers.set("Content-Length", String(getBodyByteLength(body)));
  }

  return new NextResponse(request.method === "HEAD" ? null : body, {
    ...responseInit,
    headers
  });
}

export function createMethodAwareJsonResponse(
  request: Request,
  body: unknown,
  init: MethodAwareResponseInit = {}
) {
  const serializedBody = serializeJsonBody(body);
  const {
    cacheControl: _cacheControl,
    cdnCacheControl: _cdnCacheControl,
    vercelCdnCacheControl: _vercelCdnCacheControl,
    vary: _vary,
    ...responseInit
  } = init;
  const headers = buildMethodAwareHeaders(init);

  if (!headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json; charset=utf-8");
  }

  if (request.method === "HEAD" && !headers.has("Content-Length")) {
    headers.set("Content-Length", String(getBodyByteLength(serializedBody)));
  }

  return new NextResponse(request.method === "HEAD" ? null : serializedBody, {
    ...responseInit,
    headers
  });
}

export function createNoStoreResponse(
  request: Request,
  body: MethodAwareBody,
  init: MethodAwareResponseInit = {}
) {
  return createMethodAwareResponse(request, body, {
    ...init,
    cacheControl: init.cacheControl ?? NO_STORE_CACHE_CONTROL
  });
}

export function createNoStoreJsonResponse(
  request: Request,
  body: unknown,
  init: MethodAwareResponseInit = {}
) {
  return createMethodAwareJsonResponse(request, body, {
    ...init,
    cacheControl: init.cacheControl ?? NO_STORE_CACHE_CONTROL
  });
}

export function createPrivateResponse(
  request: Request,
  body: MethodAwareBody,
  init: MethodAwareResponseInit = {}
) {
  const vary = Array.isArray(init.vary)
    ? [...init.vary, "Cookie"]
    : init.vary
      ? [init.vary, "Cookie"]
      : "Cookie";

  return createNoStoreResponse(request, body, {
    ...init,
    vary
  });
}

export function createPrivateJsonResponse(
  request: Request,
  body: unknown,
  init: MethodAwareResponseInit = {}
) {
  const vary = Array.isArray(init.vary)
    ? [...init.vary, "Cookie"]
    : init.vary
      ? [init.vary, "Cookie"]
      : "Cookie";

  return createNoStoreJsonResponse(request, body, {
    ...init,
    vary
  });
}

type ConditionalJsonResponseInit = ResponseInit & {
  cacheControl?: string;
  cdnCacheControl?: string;
  vercelCdnCacheControl?: string;
  etag?: string | null;
  vary?: string | string[];
};

export function createConditionalJsonResponse(
  request: Request,
  body: unknown,
  init: ConditionalJsonResponseInit = {}
) {
  const serializedBody = serializeJsonBody(body);
  const {
    cacheControl: _cacheControl,
    cdnCacheControl: _cdnCacheControl,
    vercelCdnCacheControl: _vercelCdnCacheControl,
    vary: _vary,
    ...responseInit
  } = init;
  const headers = buildMethodAwareHeaders(init);
  const etag = init.etag ?? createJsonEntityTag(serializedBody);
  const status = init.status ?? 200;

  if (!headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json; charset=utf-8");
  }

  if (etag) {
    headers.set("ETag", etag);
  }

  if (status >= 200 && status < 300 && etag && isRequestFresh(request, etag)) {
    return new NextResponse(null, {
      status: 304,
      headers
    });
  }

  if (request.method === "HEAD" && !headers.has("Content-Length")) {
    headers.set("Content-Length", String(getBodyByteLength(serializedBody)));
  }

  return new NextResponse(request.method === "HEAD" ? null : serializedBody, {
    ...responseInit,
    headers
  });
}
