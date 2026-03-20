import { NextResponse } from "next/server";

import { getCurrentUser, hasPermission } from "@/lib/auth";
import { getDeploymentRunById, updateDeploymentRun } from "@/lib/deployment-runs";
import { createPrivateJsonResponse } from "@/lib/http-responses";
import { enforceTrustedWriteRequest } from "@/lib/request-security";
import { deploymentRunUpdateSchema } from "@/lib/validation";

export async function GET(
  request: Request,
  { params }: { params: { id: string } }
) {
  const user = await getCurrentUser();

  if (!user) {
    return createPrivateJsonResponse(request, { error: "Unauthorized" }, { status: 401 });
  }

  const run = await getDeploymentRunById(params.id);

  if (!run) {
    return createPrivateJsonResponse(request, { error: "Deployment run not found" }, { status: 404 });
  }

  if (!hasPermission(user, "workspace.manage", { organizationSlug: run.organization.slug })) {
    return createPrivateJsonResponse(request, { error: "Unauthorized" }, { status: 403 });
  }

  return createPrivateJsonResponse(request, { run });
}

export async function HEAD(
  request: Request,
  context: { params: { id: string } }
) {
  return GET(request, context);
}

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

  const run = await getDeploymentRunById(params.id);

  if (!run) {
    return NextResponse.json({ error: "Deployment run not found" }, { status: 404 });
  }

  if (!hasPermission(user, "workspace.manage", { organizationSlug: run.organization.slug })) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  try {
    const body = await request.json();
    const parsed = deploymentRunUpdateSchema.parse(body);
    const updated = await updateDeploymentRun({
      runId: params.id,
      actorId: user.id,
      payload: parsed
    });

    return NextResponse.json({ run: updated });
  } catch (error) {
    if (error instanceof Error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ error: "Unable to update deployment run" }, { status: 400 });
  }
}
