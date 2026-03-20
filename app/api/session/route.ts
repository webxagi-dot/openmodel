import { cookies } from "next/headers";
import { NextResponse } from "next/server";

import {
  authenticateUser,
  createSessionForUser,
  deleteSessionByToken,
  getCurrentUser,
  getDefaultRouteForUser,
  serializeAuthUser,
  sessionCookieName
} from "@/lib/auth";
import { getAuditRequestContext, recordAuditEventSafely } from "@/lib/audit";
import {
  NO_STORE_CACHE_CONTROL,
  createNoStoreJsonResponse,
  createPrivateJsonResponse
} from "@/lib/http-responses";
import { logApiRequest, logEvent } from "@/lib/logger";
import { recordApiRequestMetric, recordAuthMetric, recordRateLimitMetric } from "@/lib/metrics";
import { getUnreadNotificationCount } from "@/lib/notifications";
import { buildRateLimitKey, createRateLimitHeaders, enforceRateLimit } from "@/lib/rate-limit";
import { enforceTrustedWriteRequest } from "@/lib/request-security";
import { signInSchema } from "@/lib/validation";

export async function GET(request: Request) {
  const method = request.method;
  const startedAt = Date.now();
  const requestId = request.headers.get("x-request-id")?.trim() || undefined;
  const user = await getCurrentUser();
  const unreadNotificationCount = user ? await getUnreadNotificationCount(user.id) : 0;
  const durationMs = Date.now() - startedAt;

  recordApiRequestMetric({
    route: "/api/session",
    method,
    status: 200,
    durationMs
  });
  logApiRequest({
    route: "/api/session",
    method,
    status: 200,
    durationMs,
    requestId,
    actorId: user?.id,
    organizationId: user?.organization?.id,
    result: user ? "authenticated" : "anonymous"
  });

  return createPrivateJsonResponse(request, {
    user: serializeAuthUser(user),
    unreadNotificationCount
  });
}

export async function HEAD(request: Request) {
  return GET(request);
}

export async function POST(request: Request) {
  const startedAt = Date.now();
  const auditContext = getAuditRequestContext(request);
  const trustedWriteResponse = await enforceTrustedWriteRequest(request);

  if (trustedWriteResponse) {
    return trustedWriteResponse;
  }

  try {
    const body = await request.json();
    const parsed = signInSchema.parse(body);
    const rateLimit = await enforceRateLimit({
      key: buildRateLimitKey({
        scope: "auth.sign-in",
        request,
        extra: parsed.email
      }),
      limit: 10,
      windowMs: 10 * 60 * 1000
    });

    if (!rateLimit.allowed) {
      const durationMs = Date.now() - startedAt;

      recordRateLimitMetric("auth.sign-in");
      recordAuthMetric("rate_limited");
      await recordAuditEventSafely({
        action: "auth.sign_in.rate_limited",
        category: "auth",
        summary: `Rate limit hit for ${parsed.email}.`,
        targetType: "session",
        targetLabel: parsed.email,
        ...auditContext,
        metadata: {
          method: "password"
        }
      });

      logEvent("warn", "auth.sign_in.rate_limited", {
        requestId: auditContext.requestId,
        credentialSubject: parsed.email,
        durationMs
      });
      recordApiRequestMetric({
        route: "/api/session",
        method: "POST",
        status: 429,
        durationMs
      });
      logApiRequest({
        route: "/api/session",
        method: "POST",
        status: 429,
        durationMs,
        requestId: auditContext.requestId,
        result: "rate_limited"
      });

      return createNoStoreJsonResponse(
        request,
        { error: "Too many sign-in attempts. Please wait and try again." },
        { status: 429, headers: createRateLimitHeaders(rateLimit) }
      );
    }

    const user = await authenticateUser(parsed.email, parsed.password);

    if (!user) {
      const durationMs = Date.now() - startedAt;

      recordAuthMetric("failed");
      await recordAuditEventSafely({
        action: "auth.sign_in.failed",
        category: "auth",
        summary: `Failed sign-in attempt for ${parsed.email}.`,
        targetType: "session",
        targetLabel: parsed.email,
        ...auditContext,
        metadata: {
          method: "password"
        }
      });

      logEvent("warn", "auth.sign_in.failed", {
        requestId: auditContext.requestId,
        credentialSubject: parsed.email,
        durationMs
      });
      recordApiRequestMetric({
        route: "/api/session",
        method: "POST",
        status: 401,
        durationMs
      });
      logApiRequest({
        route: "/api/session",
        method: "POST",
        status: 401,
        durationMs,
        requestId: auditContext.requestId,
        result: "invalid_credentials"
      });

      return createNoStoreJsonResponse(request, { error: "Invalid email or password" }, { status: 401 });
    }

    const session = await createSessionForUser(user.id);
    const response = createPrivateJsonResponse(request, {
      user: serializeAuthUser(user),
      redirectTo: getDefaultRouteForUser(user)
    });

    response.cookies.set({
      name: sessionCookieName,
      value: session.token,
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      expires: session.expiresAt
    });

    const durationMs = Date.now() - startedAt;

    recordAuthMetric("succeeded");
    await recordAuditEventSafely({
      action: "auth.sign_in.succeeded",
      category: "auth",
      summary: `${user.email} signed in.`,
      targetType: "session",
      targetLabel: user.email,
      actorId: user.id,
      organizationId: user.organization?.id,
      ...auditContext,
      metadata: {
        method: "password",
        redirectTo: getDefaultRouteForUser(user)
      }
    });

    logEvent("info", "auth.sign_in.succeeded", {
      requestId: auditContext.requestId,
      actorId: user.id,
      organizationId: user.organization?.id,
      redirectTo: getDefaultRouteForUser(user),
      durationMs
    });
    recordApiRequestMetric({
      route: "/api/session",
      method: "POST",
      status: 200,
      durationMs
    });
    logApiRequest({
      route: "/api/session",
      method: "POST",
      status: 200,
      durationMs,
      requestId: auditContext.requestId,
      actorId: user.id,
      organizationId: user.organization?.id,
      result: "signed_in"
    });

    return response;
  } catch (error) {
    const durationMs = Date.now() - startedAt;

    logEvent("warn", "auth.sign_in.rejected", {
      requestId: auditContext.requestId,
      error,
      durationMs
    });
    recordApiRequestMetric({
      route: "/api/session",
      method: "POST",
      status: 400,
      durationMs
    });
    logApiRequest({
      route: "/api/session",
      method: "POST",
      status: 400,
      durationMs,
      requestId: auditContext.requestId,
      result: "invalid_request",
      error: error instanceof Error ? error.message : "Unable to sign in"
    });

    if (error instanceof Error) {
      return createNoStoreJsonResponse(request, { error: error.message }, { status: 400 });
    }

    return createNoStoreJsonResponse(request, { error: "Unable to sign in" }, { status: 400 });
  }
}

export async function DELETE(request: Request) {
  const startedAt = Date.now();
  const auditContext = getAuditRequestContext(request);
  const trustedWriteResponse = await enforceTrustedWriteRequest(request);

  if (trustedWriteResponse) {
    return trustedWriteResponse;
  }
  const user = await getCurrentUser();
  const token = cookies().get(sessionCookieName)?.value;
  await deleteSessionByToken(token);

  const response = createPrivateJsonResponse(request, { ok: true });
  response.cookies.set({
    name: sessionCookieName,
    value: "",
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: new Date(0)
  });
  response.headers.set("Cache-Control", NO_STORE_CACHE_CONTROL);

  if (user) {
    await recordAuditEventSafely({
      action: "auth.sign_out.succeeded",
      category: "auth",
      summary: `${user.email} signed out.`,
      targetType: "session",
      targetLabel: user.email,
      actorId: user.id,
      organizationId: user.organization?.id,
      ...auditContext
    });
  }

  const durationMs = Date.now() - startedAt;

  logEvent("info", "auth.sign_out.succeeded", {
    requestId: auditContext.requestId,
    actorId: user?.id,
    organizationId: user?.organization?.id,
    durationMs
  });
  recordApiRequestMetric({
    route: "/api/session",
    method: "DELETE",
    status: 200,
    durationMs
  });
  logApiRequest({
    route: "/api/session",
    method: "DELETE",
    status: 200,
    durationMs,
    requestId: auditContext.requestId,
    actorId: user?.id,
    organizationId: user?.organization?.id,
    result: "signed_out"
  });

  return response;
}
