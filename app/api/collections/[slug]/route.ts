import { NextResponse } from "next/server";

import { getAuditRequestContext, recordAuditEventSafely } from "@/lib/audit";
import { getCurrentUser, hasPermission } from "@/lib/auth";
import {
  getCollectionBySlug,
  getPublicCollectionBySlug,
  serializeCollectionForPublicView,
  setCollectionFeaturedState,
  updateCollection
} from "@/lib/community";
import { requestHasCookieHeader } from "@/lib/http-cache";
import { enforceTrustedWriteRequest } from "@/lib/request-security";
import {
  PUBLIC_JSON_CACHE_CONTROL,
  createConditionalJsonResponse,
  createMethodAwareJsonResponse,
  createPrivateJsonResponse
} from "@/lib/http-responses";
import { collectionModerationSchema, collectionUpdateSchema } from "@/lib/validation";

export async function GET(
  request: Request,
  { params }: { params: { slug: string } }
) {
  const hasCookie = requestHasCookieHeader(request);
  const user = hasCookie ? await getCurrentUser() : null;
  const collection = hasCookie
    ? await getCollectionBySlug(params.slug, user?.id)
    : await getPublicCollectionBySlug(params.slug);

  if (!collection) {
    return hasCookie
      ? createPrivateJsonResponse(request, { error: "Collection not found" }, { status: 404 })
      : createMethodAwareJsonResponse(
          request,
          { error: "Collection not found" },
          {
            status: 404,
            headers: {
              "Cache-Control": "no-store"
            }
          }
        );
  }

  return hasCookie
    ? createPrivateJsonResponse(request, collection)
    : createConditionalJsonResponse(request, collection, {
        cacheControl: PUBLIC_JSON_CACHE_CONTROL
      });
}

export async function HEAD(
  request: Request,
  context: { params: { slug: string } }
) {
  return GET(request, context);
}

export async function PATCH(
  request: Request,
  { params }: { params: { slug: string } }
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

  const body = await request.json().catch(() => null);
  const isModerationPayload = Boolean(
    body && typeof body === "object" && Object.prototype.hasOwnProperty.call(body, "isFeatured")
  );

  if (isModerationPayload) {
    if (!hasPermission(user, "submission.status.update")) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
    }

    try {
      const payload = collectionModerationSchema.parse(body);
      const collection = await setCollectionFeaturedState(params.slug, payload.isFeatured);
      const publicCollection = await serializeCollectionForPublicView(collection);

      await recordAuditEventSafely({
        action: payload.isFeatured ? "community.collection.featured" : "community.collection.unfeatured",
        category: "community",
        summary: `${collection.title} was ${payload.isFeatured ? "featured" : "unfeatured"}.`,
        actorId: user.id,
        organizationId: user.organization?.id,
        targetType: "collection",
        targetId: collection.id,
        targetLabel: collection.title,
        ...auditContext,
        metadata: {
          isFeatured: payload.isFeatured,
          slug: collection.slug
        }
      });

      return NextResponse.json({ collection: publicCollection });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unable to update collection feature state";
      const status = message === "Collection not found" ? 404 : 400;

      return NextResponse.json({ error: message }, { status });
    }
  }

  try {
    const payload = collectionUpdateSchema.parse(body);
    const collection = await updateCollection(params.slug, {
      ...payload,
      userId: user.id
    });

    return NextResponse.json({ collection });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to update collection";
    const status =
      message === "Collection not found"
        ? 404
        : message === "You do not have access to edit this collection"
          ? 403
          : 400;

    return NextResponse.json({ error: message }, { status });
  }
}
