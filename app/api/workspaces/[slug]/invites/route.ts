import { NextResponse } from "next/server";

import { getCurrentUser, hasPermission } from "@/lib/auth";
import { createPrivateJsonResponse } from "@/lib/http-responses";
import { enforceTrustedWriteRequest } from "@/lib/request-security";
import { createWorkspaceInvite, listWorkspaceInvites } from "@/lib/workspace-members";
import { organizationInviteCreateSchema } from "@/lib/validation";

export async function GET(
  request: Request,
  { params }: { params: { slug: string } }
) {
  const user = await getCurrentUser();

  if (!user || !hasPermission(user, "workspace.read", { organizationSlug: params.slug })) {
    return createPrivateJsonResponse(request, { error: "Unauthorized" }, { status: user ? 403 : 401 });
  }

  const invites = await listWorkspaceInvites(params.slug);
  return createPrivateJsonResponse(request, { invites });
}

export async function HEAD(
  request: Request,
  context: { params: { slug: string } }
) {
  return GET(request, context);
}

export async function POST(
  request: Request,
  { params }: { params: { slug: string } }
) {
  const trustedWriteResponse = await enforceTrustedWriteRequest(request);

  if (trustedWriteResponse) {
    return trustedWriteResponse;
  }

  const user = await getCurrentUser();

  if (!user || !hasPermission(user, "workspace.manage", { organizationSlug: params.slug })) {
    return NextResponse.json({ error: "Unauthorized" }, { status: user ? 403 : 401 });
  }

  try {
    const body = await request.json();
    const parsed = organizationInviteCreateSchema.parse(body);
    const invite = await createWorkspaceInvite({
      organizationSlug: params.slug,
      invitedById: user.id,
      payload: parsed
    });

    return NextResponse.json({ invite }, { status: 201 });
  } catch (error) {
    if (error instanceof Error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ error: "Unable to create workspace invite" }, { status: 400 });
  }
}
