import { NextResponse } from "next/server";

import { getCurrentUser, hasPermission } from "@/lib/auth";
import { createPrivateJsonResponse } from "@/lib/http-responses";
import {
  listNotificationPreferencesForUser,
  updateNotificationPreferences
} from "@/lib/notifications";
import { enforceTrustedWriteRequest } from "@/lib/request-security";
import { notificationPreferenceBatchSchema } from "@/lib/validation";

export async function GET(request: Request) {
  const user = await getCurrentUser();

  if (!user || !hasPermission(user, "notification.read", { organizationSlug: user.organization?.slug })) {
    return createPrivateJsonResponse(request, { error: "Unauthorized" }, { status: user ? 403 : 401 });
  }

  const preferences = await listNotificationPreferencesForUser(user.id);
  return createPrivateJsonResponse(request, { preferences });
}

export async function HEAD(request: Request) {
  return GET(request);
}

export async function PUT(request: Request) {
  const trustedWriteResponse = await enforceTrustedWriteRequest(request);

  if (trustedWriteResponse) {
    return trustedWriteResponse;
  }

  const user = await getCurrentUser();

  if (!user || !hasPermission(user, "notification.read", { organizationSlug: user.organization?.slug })) {
    return NextResponse.json({ error: "Unauthorized" }, { status: user ? 403 : 401 });
  }

  try {
    const body = await request.json();
    const parsed = notificationPreferenceBatchSchema.parse(body);
    const preferences = await updateNotificationPreferences(user.id, parsed.preferences);

    return NextResponse.json({ preferences });
  } catch (error) {
    if (error instanceof Error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ error: "Unable to update notification preferences" }, { status: 400 });
  }
}
