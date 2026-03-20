import { NextResponse } from "next/server";
import { Prisma } from "@/generated/prisma/sqlite";
import { getAuditRequestContext, recordAuditEventSafely } from "@/lib/audit";
import { revalidateSubmissionPublicationPaths } from "@/lib/revalidation";

import { canAccessSubmission, getCurrentUser, hasPermission } from "@/lib/auth";
import { enforceTrustedWriteRequest } from "@/lib/request-security";
import { createPrivateJsonResponse } from "@/lib/http-responses";
import { getSubmissionById, updateSubmissionStatus } from "@/lib/submissions";
import { reviewUpdateSchema } from "@/lib/validation";

export async function GET(
  request: Request,
  { params }: { params: { id: string } }
) {
  const user = await getCurrentUser();
  const submission = await getSubmissionById(params.id);

  if (!submission) {
    return createPrivateJsonResponse(request, { error: "Submission not found" }, { status: 404 });
  }

  if (!user || !canAccessSubmission(user, submission.organization.slug)) {
    return createPrivateJsonResponse(request, { error: "Unauthorized" }, { status: user ? 403 : 401 });
  }

  return createPrivateJsonResponse(request, { submission });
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
  const user = await getCurrentUser();
  const submission = await getSubmissionById(params.id);
  const auditContext = getAuditRequestContext(request);
  const trustedWriteResponse = await enforceTrustedWriteRequest(request);

  if (trustedWriteResponse) {
    return trustedWriteResponse;
  }

  if (!submission) {
    return NextResponse.json({ error: "Submission not found" }, { status: 404 });
  }

  if (!user || !hasPermission(user, "submission.status.update", { organizationSlug: submission.organization.slug })) {
    return NextResponse.json({ error: "Unauthorized" }, { status: user ? 403 : 401 });
  }

  try {
    const body = await request.json();
    const parsed = reviewUpdateSchema.parse({ ...body, actorId: user.id });
    const updatedSubmission = await updateSubmissionStatus(params.id, parsed);

    await recordAuditEventSafely({
      action: "submission.status_updated",
      category: "submission",
      summary: `${submission.releaseName} moved from ${submission.status} to ${updatedSubmission.status}.`,
      actorId: user.id,
      organizationId: submission.organization.id,
      targetType: "submission",
      targetId: submission.id,
      targetLabel: submission.releaseName,
      ...auditContext,
      metadata: {
        previousStatus: submission.status,
        nextStatus: updatedSubmission.status
      }
    });

    if (updatedSubmission.publishedResourceVersion) {
      await revalidateSubmissionPublicationPaths(updatedSubmission);
    }

    return NextResponse.json({ submission: updatedSubmission });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
      return NextResponse.json({ error: "Submission not found" }, { status: 404 });
    }

    if (error instanceof Error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ error: "Unable to update submission" }, { status: 400 });
  }
}
