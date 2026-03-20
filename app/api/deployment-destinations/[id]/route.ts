import { NextResponse } from "next/server";

import { getCurrentUser, hasPermission } from "@/lib/auth";
import {
  deleteDeploymentDestination,
  getDeploymentDestinationById,
  updateDeploymentDestination
} from "@/lib/deployment-destinations";
import { deploymentDestinationSchema } from "@/lib/validation";
import { enforceTrustedWriteRequest } from "@/lib/request-security";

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

  const destination = await getDeploymentDestinationById(params.id);

  if (!destination) {
    return NextResponse.json({ error: "Destination not found" }, { status: 404 });
  }

  if (!hasPermission(user, "workspace.manage", { organizationSlug: destination.organization.slug })) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  try {
    const body = await request.json();
    const parsed = deploymentDestinationSchema.parse(body);
    const updated = await updateDeploymentDestination({
      destinationId: params.id,
      actorId: user.id,
      payload: parsed
    });

    return NextResponse.json({ destination: updated });
  } catch (error) {
    if (error instanceof Error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ error: "Unable to update deployment destination" }, { status: 400 });
  }
}

export async function DELETE(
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

  const destination = await getDeploymentDestinationById(params.id);

  if (!destination) {
    return NextResponse.json({ error: "Destination not found" }, { status: 404 });
  }

  if (!hasPermission(user, "workspace.manage", { organizationSlug: destination.organization.slug })) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  try {
    await deleteDeploymentDestination({ destinationId: params.id });
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof Error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ error: "Unable to delete deployment destination" }, { status: 400 });
  }
}
