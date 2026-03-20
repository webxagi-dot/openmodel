import { NextResponse } from "next/server";

import { getAuditRequestContext, recordAuditEventSafely } from "@/lib/audit";
import { getCurrentUser } from "@/lib/auth";
import { createDiscussionPost } from "@/lib/community";
import { buildRateLimitKey, createRateLimitHeaders, enforceRateLimit } from "@/lib/rate-limit";
import { enforceTrustedWriteRequest } from "@/lib/request-security";
import { discussionPostCreateSchema } from "@/lib/validation";

export async function POST(
  request: Request,
  { params }: { params: { id: string } }
) {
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
      scope: "discussion.reply.create",
      request,
      userId: user.id,
      extra: params.id
    }),
    limit: 30,
    windowMs: 30 * 60 * 1000
  });

  if (!rateLimit.allowed) {
    await recordAuditEventSafely({
      action: "community.discussion_reply.rate_limited",
      category: "community",
      summary: `${user.email} hit the discussion reply rate limit.`,
      actorId: user.id,
      organizationId: user.organization?.id,
      targetType: "discussion_thread",
      targetId: params.id,
      ...auditContext
    });

    return NextResponse.json(
      { error: "Too many discussion replies created recently. Please wait and try again." },
      { status: 429, headers: createRateLimitHeaders(rateLimit) }
    );
  }

  try {
    const payload = discussionPostCreateSchema.parse(await request.json());
    const thread = await createDiscussionPost({
      threadId: params.id,
      body: payload.body,
      userId: user.id
    });

    await recordAuditEventSafely({
      action: "community.discussion_reply.created",
      category: "community",
      summary: `A reply was added to ${thread?.title ?? params.id}.`,
      actorId: user.id,
      organizationId: user.organization?.id,
      targetType: "discussion_thread",
      targetId: params.id,
      targetLabel: thread?.title ?? undefined,
      ...auditContext,
      metadata: {
        replyLength: payload.body.length
      }
    });

    return NextResponse.json({ thread }, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Unable to create discussion reply" },
      { status: 400 }
    );
  }
}
