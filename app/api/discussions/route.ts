import { NextResponse } from "next/server";

import { getAuditRequestContext, recordAuditEventSafely } from "@/lib/audit";
import { getCurrentUser } from "@/lib/auth";
import {
  createDiscussionThread,
  listPublicDiscussionThreadsPage,
  parseCatalogResourceType,
  parsePublicDiscussionSort
} from "@/lib/community";
import {
  PUBLIC_JSON_CACHE_CONTROL,
  createConditionalJsonResponse
} from "@/lib/http-responses";
import { buildPageLinkHeader, normalizeLimit, normalizePage } from "@/lib/pagination";
import { buildRateLimitKey, createRateLimitHeaders, enforceRateLimit } from "@/lib/rate-limit";
import { enforceTrustedWriteRequest } from "@/lib/request-security";
import { discussionThreadCreateSchema } from "@/lib/validation";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const filters = {
    q: searchParams.get("q"),
    resourceType: parseCatalogResourceType(searchParams.get("type")),
    resourceSlug: searchParams.get("slug"),
    page: normalizePage(searchParams.get("page")),
    limit: normalizeLimit(searchParams.get("per_page") ?? searchParams.get("limit"), 12, 50),
    sort: parsePublicDiscussionSort(searchParams.get("sort"))
  };
  const result = await listPublicDiscussionThreadsPage(filters);
  const linkHeader = buildPageLinkHeader(request.url, result.pageInfo);

  return createConditionalJsonResponse(
    request,
    {
      count: result.pageInfo.totalCount,
      pageInfo: result.pageInfo,
      sort: result.sort,
      threads: result.threads
    },
    {
      cacheControl: PUBLIC_JSON_CACHE_CONTROL,
      headers: linkHeader ? { Link: linkHeader } : undefined
    }
  );
}

export async function HEAD(request: Request) {
  return GET(request);
}

export async function POST(request: Request) {
  const trustedWriteResponse = await enforceTrustedWriteRequest(request);

  if (trustedWriteResponse) {
    return trustedWriteResponse;
  }

  const user = await getCurrentUser();
  const auditContext = getAuditRequestContext(request);

  if (!user) {
    return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  }

  const rateLimit = await enforceRateLimit({
    key: buildRateLimitKey({
      scope: "discussion.thread.create",
      request,
      userId: user.id
    }),
    limit: 10,
    windowMs: 30 * 60 * 1000
  });

  if (!rateLimit.allowed) {
    await recordAuditEventSafely({
      action: "community.discussion_thread.rate_limited",
      category: "community",
      summary: `${user.email} hit the discussion thread rate limit.`,
      actorId: user.id,
      organizationId: user.organization?.id,
      targetType: "discussion_thread",
      ...auditContext
    });

    return NextResponse.json(
      { error: "Too many discussion threads created recently. Please wait and try again." },
      { status: 429, headers: createRateLimitHeaders(rateLimit) }
    );
  }

  try {
    const payload = discussionThreadCreateSchema.parse(await request.json());
    const thread = await createDiscussionThread({
      ...payload,
      userId: user.id
    });

    await recordAuditEventSafely({
      action: "community.discussion_thread.created",
      category: "community",
      summary: `${thread.title} was created.`,
      actorId: user.id,
      organizationId: user.organization?.id,
      targetType: "discussion_thread",
      targetId: thread.id,
      targetLabel: thread.title,
      ...auditContext,
      metadata: {
        resourceType: payload.resourceType,
        resourceSlug: payload.resourceSlug
      }
    });

    return NextResponse.json({ thread }, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Unable to create discussion thread" },
      { status: 400 }
    );
  }
}
