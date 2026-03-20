import { NextResponse } from "next/server";
import { Prisma } from "@/generated/prisma/sqlite";

import { getAuditRequestContext, recordAuditEventSafely } from "@/lib/audit";
import { canAccessSubmission, getCurrentUser, hasPermission } from "@/lib/auth";
import { createPrivateJsonResponse } from "@/lib/http-responses";
import { enforceTrustedWriteRequest } from "@/lib/request-security";
import { assignReviewer, getSubmissionById } from "@/lib/submissions";
import { reviewerAssignmentSchema } from "@/lib/validation";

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

  return createPrivateJsonResponse(request, { assignments: submission.assignments });
}

export async function HEAD(
  request: Request,
  context: { params: { id: string } }
) {
  return GET(request, context);
}

export async function POST(
  request: Request,
  { params }: { params: { id: string } }
) {
  const trustedWriteResponse = await enforceTrustedWriteRequest(request);

  if (trustedWriteResponse) {
    return trustedWriteResponse;
  }

  const user = await getCurrentUser();
  const submission = await getSubmissionById(params.id);
  const auditContext = getAuditRequestContext(request);

  if (!submission) {
    return NextResponse.json({ error: "Submission not found" }, { status: 404 });
  }

  if (!user || !hasPermission(user, "submission.assign", { organizationSlug: submission.organization.slug })) {
    return NextResponse.json({ error: "Unauthorized" }, { status: user ? 403 : 401 });
  }

  try {
    const body = await request.json();
    const parsed = reviewerAssignmentSchema.parse({ ...body, actorId: user.id });
    const updatedSubmission = await assignReviewer(params.id, parsed);

    await recordAuditEventSafely({
      action: "submission.reviewer_assigned",
      category: "submission",
      summary: `Reviewer assignment updated for ${submission.releaseName}.`,
      actorId: user.id,
      organizationId: submission.organization.id,
      targetType: "submission",
      targetId: submission.id,
      targetLabel: submission.releaseName,
      ...auditContext,
      metadata: {
        reviewerId: parsed.reviewerId,
        slaHours: parsed.slaHours,
        assignmentCount: updatedSubmission.assignments.length
      }
    });

    return NextResponse.json({ submission: updatedSubmission });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
      return NextResponse.json({ error: "Submission not found" }, { status: 404 });
    }

    if (error instanceof Error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ error: "Unable to assign reviewer" }, { status: 400 });
  }
}
