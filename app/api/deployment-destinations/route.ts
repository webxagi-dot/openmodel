import { NextResponse } from "next/server";

import { getCurrentUser, hasPermission } from "@/lib/auth";
import { createPrivateJsonResponse } from "@/lib/http-responses";
import { enforceTrustedWriteRequest } from "@/lib/request-security";
import { createDeploymentDestination, listOrganizationDeploymentDestinations } from "@/lib/deployment-destinations";
import { deploymentDestinationSchema } from "@/lib/validation";

export async function GET(request: Request) {
  const user = await getCurrentUser();

  if (!user || !user.organization || !hasPermission(user, "workspace.manage", { organizationSlug: user.organization.slug })) {
    return createPrivateJsonResponse(request, { error: "Unauthorized" }, { status: user ? 403 : 401 });
  }

  const destinations = await listOrganizationDeploymentDestinations(user.organization.slug);
  return createPrivateJsonResponse(request, { destinations });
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

  if (!user || !user.organization || !hasPermission(user, "workspace.manage", { organizationSlug: user.organization.slug })) {
    return NextResponse.json({ error: "Unauthorized" }, { status: user ? 403 : 401 });
  }

  try {
    const body = await request.json();
    const parsed = deploymentDestinationSchema.parse(body);
    const destination = await createDeploymentDestination({
      organizationSlug: user.organization.slug,
      actorId: user.id,
      payload: parsed
    });

    return NextResponse.json({ destination }, { status: 201 });
  } catch (error) {
    if (error instanceof Error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ error: "Unable to create deployment destination" }, { status: 400 });
  }
}
