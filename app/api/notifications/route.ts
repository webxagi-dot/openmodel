import { NextResponse } from "next/server";

import { getCurrentUser, hasPermission } from "@/lib/auth";
import { createPrivateJsonResponse } from "@/lib/http-responses";
import {
  listNotificationsForUser,
  markAllNotificationsRead
} from "@/lib/notifications";
import { enforceTrustedWriteRequest } from "@/lib/request-security";

export async function GET(request: Request) {
  const user = await getCurrentUser();

  if (!user || !hasPermission(user, "notification.read", { organizationSlug: user.organization?.slug })) {
    return createPrivateJsonResponse(request, { error: "Unauthorized" }, { status: user ? 403 : 401 });
  }

  const notifications = await listNotificationsForUser(user.id);
  return createPrivateJsonResponse(request, { notifications });
}

export async function HEAD(request: Request) {
  return GET(request);
}

export async function PATCH(request: Request) {
  const trustedWriteResponse = await enforceTrustedWriteRequest(request);

  if (trustedWriteResponse) {
    return trustedWriteResponse;
  }

  const user = await getCurrentUser();

  if (!user || !hasPermission(user, "notification.read", { organizationSlug: user.organization?.slug })) {
    return NextResponse.json({ error: "Unauthorized" }, { status: user ? 403 : 401 });
  }

  await markAllNotificationsRead(user.id);
  const notifications = await listNotificationsForUser(user.id, "read");
  return NextResponse.json({ notifications });
}
