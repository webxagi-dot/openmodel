import { NextResponse } from "next/server";

import { getCurrentUser, hasPermission } from "@/lib/auth";
import { enforceTrustedWriteRequest } from "@/lib/request-security";
import { markNotificationStatus } from "@/lib/notifications";
import { notificationUpdateSchema } from "@/lib/validation";

export async function PATCH(
  request: Request,
  { params }: { params: { id: string } }
) {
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
    const parsed = notificationUpdateSchema.parse(body);
    await markNotificationStatus(params.id, user.id, parsed.status);

    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof Error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ error: "Unable to update notification" }, { status: 400 });
  }
}
