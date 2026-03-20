import { NextResponse } from "next/server";

import { getCurrentUser, hasPermission } from "@/lib/auth";
import { enforceTrustedWriteRequest } from "@/lib/request-security";
import { getDeploymentRunById, rollbackDeploymentRun } from "@/lib/deployment-runs";

export async function POST(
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
    const rollbackRun = await rollbackDeploymentRun({
      runId: params.id,
      actorId: user.id
    });

    return NextResponse.json({ run: rollbackRun }, { status: 201 });
  } catch (error) {
    if (error instanceof Error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ error: "Unable to queue rollback" }, { status: 400 });
  }
}
