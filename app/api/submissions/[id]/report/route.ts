import { NextResponse } from "next/server";
import { Prisma } from "@/generated/prisma/sqlite";
import { getAuditRequestContext, recordAuditEventSafely } from "@/lib/audit";
import { revalidateReportPublicationPaths } from "@/lib/revalidation";

import { getCurrentUser, hasPermission } from "@/lib/auth";
import { enforceTrustedWriteRequest } from "@/lib/request-security";
import { getSubmissionById, updateReportVisibility } from "@/lib/submissions";
import { reportPublicationSchema } from "@/lib/validation";

export async function PATCH(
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

  if (!user || !hasPermission(user, "submission.report.publish", { organizationSlug: submission.organization.slug })) {
    return NextResponse.json({ error: "Unauthorized" }, { status: user ? 403 : 401 });
  }

  try {
    const body = await request.json();
    const parsed = reportPublicationSchema.parse({ ...body, actorId: user.id });
    const updatedSubmission = await updateReportVisibility(params.id, parsed);

    await recordAuditEventSafely({
      action: "submission.report_visibility_updated",
      category: "submission",
      summary: `Report visibility for ${submission.releaseName} changed to ${updatedSubmission.reportVisibility}.`,
      actorId: user.id,
      organizationId: submission.organization.id,
      targetType: "submission",
      targetId: submission.id,
      targetLabel: submission.releaseName,
      ...auditContext,
      metadata: {
        previousVisibility: submission.reportVisibility,
        nextVisibility: updatedSubmission.reportVisibility
      }
    });

    revalidateReportPublicationPaths(params.id);

    return NextResponse.json({ submission: updatedSubmission });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
      return NextResponse.json({ error: "Submission not found" }, { status: 404 });
    }

    if (error instanceof Error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ error: "Unable to update report visibility" }, { status: 400 });
  }
}
