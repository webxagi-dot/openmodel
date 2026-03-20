import { NextResponse } from "next/server";

import { getCurrentUser, hasPermission } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { enforceTrustedWriteRequest } from "@/lib/request-security";
import { updateWorkspaceInvite } from "@/lib/workspace-members";
import { organizationInviteUpdateSchema } from "@/lib/validation";

export async function PATCH(
  request: Request,
  { params }: { params: { id: string } }
) {
  const trustedWriteResponse = await enforceTrustedWriteRequest(request);

  if (trustedWriteResponse) {
    return trustedWriteResponse;
  }

  const user = await getCurrentUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const invite = await prisma.organizationInvite.findUnique({
    where: {
      id: params.id
    },
    select: {
      organization: {
        select: {
          slug: true
        }
      }
    }
  });

  if (!invite) {
    return NextResponse.json({ error: "Invite not found" }, { status: 404 });
  }

  if (!hasPermission(user, "workspace.manage", { organizationSlug: invite.organization.slug })) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  try {
    const body = await request.json();
    const parsed = organizationInviteUpdateSchema.parse(body);
    const updatedInvite = await updateWorkspaceInvite({
      inviteId: params.id,
      actorId: user.id,
      payload: parsed
    });

    return NextResponse.json({ invite: updatedInvite });
  } catch (error) {
    if (error instanceof Error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ error: "Unable to update workspace invite" }, { status: 400 });
  }
}
