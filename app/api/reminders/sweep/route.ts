import { NextResponse } from "next/server";

import { getCurrentUser, hasPermission } from "@/lib/auth";
import { enforceTrustedWriteRequest } from "@/lib/request-security";
import { runReminderSweep } from "@/lib/submissions";
import { reminderSweepSchema } from "@/lib/validation";

export async function POST(request: Request) {
  const trustedWriteResponse = await enforceTrustedWriteRequest(request);

  if (trustedWriteResponse) {
    return trustedWriteResponse;
  }

  const user = await getCurrentUser();

  try {
    const body = await request.json().catch(() => ({}));
    const parsed = reminderSweepSchema.parse(body);

    if (!user || !hasPermission(user, "reminder.run", { organizationSlug: parsed.organizationSlug })) {
      return NextResponse.json({ error: "Unauthorized" }, { status: user ? 403 : 401 });
    }

    const summary = await runReminderSweep({
      actorId: user.id,
      organizationSlug: parsed.organizationSlug
    });

    return NextResponse.json({ summary });
  } catch (error) {
    if (error instanceof Error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ error: "Unable to run reminder sweep" }, { status: 400 });
  }
}
