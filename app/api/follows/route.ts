import { NextResponse } from "next/server";

import { getCurrentUser } from "@/lib/auth";
import { requestHasCookieHeader } from "@/lib/http-cache";
import {
  followTarget,
  getFollowSnapshot,
  listFollowedTargets,
  parseFollowTargetType,
  resolveFollowTarget,
  unfollowTarget
} from "@/lib/follows";
import {
  PUBLIC_JSON_CACHE_CONTROL,
  createConditionalJsonResponse,
  createMethodAwareJsonResponse,
  createPrivateJsonResponse
} from "@/lib/http-responses";
import { enforceTrustedWriteRequest } from "@/lib/request-security";
import { followMutationSchema } from "@/lib/validation";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const mine = searchParams.get("mine") === "true";
  const hasCookie = requestHasCookieHeader(request);
  const user = mine || hasCookie ? await getCurrentUser() : null;

  if (mine) {
    if (!user) {
      return createPrivateJsonResponse(request, { error: "Sign in required" }, { status: 401 });
    }

    const follows = await listFollowedTargets(user.id);
    return createPrivateJsonResponse(request, { follows });
  }

  const targetType = parseFollowTargetType(searchParams.get("type"));
  const targetKey = searchParams.get("key")?.trim();

  if (!targetType || !targetKey) {
    const response = { error: "type and key are required" };
    return hasCookie
      ? createPrivateJsonResponse(request, response, { status: 400 })
      : createMethodAwareJsonResponse(request, response, {
          status: 400,
          headers: {
            "Cache-Control": "no-store"
          }
        });
  }

  const target = await resolveFollowTarget(targetType, targetKey, user?.id);

  if (!target) {
    const response = { error: "Target not found" };
    return hasCookie
      ? createPrivateJsonResponse(request, response, { status: 404 })
      : createMethodAwareJsonResponse(request, response, {
          status: 404,
          headers: {
            "Cache-Control": "no-store"
          }
        });
  }

  const snapshot = await getFollowSnapshot(targetType, targetKey, user?.id);

  return hasCookie
    ? createPrivateJsonResponse(request, snapshot)
    : createConditionalJsonResponse(request, snapshot, {
        cacheControl: PUBLIC_JSON_CACHE_CONTROL
      });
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

  if (!user) {
    return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  }

  try {
    const payload = followMutationSchema.parse(await request.json());
    const snapshot = await followTarget(user.id, payload.targetType, payload.targetKey);
    return NextResponse.json(snapshot, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Unable to follow target" },
      { status: 400 }
    );
  }
}

export async function DELETE(request: Request) {
  const trustedWriteResponse = await enforceTrustedWriteRequest(request);

  if (trustedWriteResponse) {
    return trustedWriteResponse;
  }

  const user = await getCurrentUser();

  if (!user) {
    return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  }

  try {
    const payload = followMutationSchema.parse(await request.json());
    const snapshot = await unfollowTarget(user.id, payload.targetType, payload.targetKey);
    return NextResponse.json(snapshot);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Unable to unfollow target" },
      { status: 400 }
    );
  }
}
