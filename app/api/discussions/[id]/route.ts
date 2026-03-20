import { NextResponse } from "next/server";

import { getAuditRequestContext, recordAuditEventSafely } from "@/lib/audit";
import { getCurrentUser, hasPermission } from "@/lib/auth";
import {
  getPublicDiscussionThreadById,
  serializeDiscussionThreadForPublicView,
  setDiscussionThreadPinnedState
} from "@/lib/community";
import {
  PUBLIC_JSON_CACHE_CONTROL,
  createConditionalJsonResponse,
  createMethodAwareJsonResponse
} from "@/lib/http-responses";
import { enforceTrustedWriteRequest } from "@/lib/request-security";
import { discussionThreadModerationSchema } from "@/lib/validation";

export async function GET(
  request: Request,
  { params }: { params: { id: string } }
) {
  const thread = await getPublicDiscussionThreadById(params.id);

  if (!thread) {
    return createMethodAwareJsonResponse(
      request,
      { error: "Discussion thread not found" },
      {
        status: 404,
        headers: {
          "Cache-Control": "no-store"
        }
      }
    );
  }

  return createConditionalJsonResponse(request, thread, {
    cacheControl: PUBLIC_JSON_CACHE_CONTROL
  });
}

export async function HEAD(
  request: Request,
  context: { params: { id: string } }
) {
  return GET(request, context);
}

export async function PATCH(
  request: Request,
  { params }: { params: { id: string } }
) {
  const user = await getCurrentUser();
  const auditContext = getAuditRequestContext(request);
  const trustedWriteResponse = await enforceTrustedWriteRequest(request);

  if (trustedWriteResponse) {
    return trustedWriteResponse;
  }


  if (!user) {
    return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  }

  if (!hasPermission(user, "submission.status.update")) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  try {
    const payload = discussionThreadModerationSchema.parse(await request.json());
    const thread = await setDiscussionThreadPinnedState(params.id, payload.isPinned);
    const publicThread = await serializeDiscussionThreadForPublicView(thread);

    await recordAuditEventSafely({
      action: payload.isPinned ? "community.discussion_thread.pinned" : "community.discussion_thread.unpinned",
      category: "community",
      summary: `${thread.title} was ${payload.isPinned ? "pinned" : "unpinned"}.`,
      actorId: user.id,
      organizationId: user.organization?.id,
      targetType: "discussion_thread",
      targetId: thread.id,
      targetLabel: thread.title,
      ...auditContext,
      metadata: {
        isPinned: payload.isPinned
      }
    });

    return NextResponse.json({ thread: publicThread });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to update discussion thread";
    const status =
      message === "Discussion thread not found"
        ? 404
        : message === "Only 4 discussions can be pinned at once"
          ? 409
          : 400;

    return NextResponse.json({ error: message }, { status });
  }
}
