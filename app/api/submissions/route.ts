import { NextResponse } from "next/server";

import { getAuditRequestContext, recordAuditEventSafely } from "@/lib/audit";
import { getCurrentUser } from "@/lib/auth";
import { createPrivateJsonResponse } from "@/lib/http-responses";
import { buildRateLimitKey, createRateLimitHeaders, enforceRateLimit } from "@/lib/rate-limit";
import { enforceTrustedWriteRequest } from "@/lib/request-security";
import {
  createSubmission,
  listSubmissions,
  listSubmissionsByOrganization
} from "@/lib/submissions";
import { submissionSchema } from "@/lib/validation";

export async function GET(request: Request) {
  const user = await getCurrentUser();

  if (!user) {
    return createPrivateJsonResponse(request, { error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const status = searchParams.get("status") || undefined;

  if (user.role === "reviewer") {
    const submissions = await listSubmissions(status);
    return createPrivateJsonResponse(request, { submissions });
  }

  if (!user.organization?.slug) {
    return createPrivateJsonResponse(request, { error: "Unauthorized" }, { status: 403 });
  }

  const submissions = await listSubmissionsByOrganization(user.organization.slug);
  return createPrivateJsonResponse(request, { submissions });
}

export async function HEAD(request: Request) {
  return GET(request);
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  const auditContext = getAuditRequestContext(request);
  const trustedWriteResponse = await enforceTrustedWriteRequest(request);

  if (trustedWriteResponse) {
    return trustedWriteResponse;
  }

  if (!user) {
    return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  }

  if (user.role !== "org_admin" || !user.organization) {
    return NextResponse.json({ error: "Organization admin access required" }, { status: 403 });
  }

  const rateLimit = await enforceRateLimit({
    key: buildRateLimitKey({
      scope: "submission.create",
      request,
      userId: user.id
    }),
    limit: 12,
    windowMs: 60 * 60 * 1000
  });

  if (!rateLimit.allowed) {
    await recordAuditEventSafely({
      action: "submission.create.rate_limited",
      category: "submission",
      summary: `${user.email} hit the submission creation rate limit.`,
      actorId: user.id,
      organizationId: user.organization.id,
      targetType: "submission",
      ...auditContext
    });

    return NextResponse.json(
      { error: "Too many submissions created recently. Please wait and try again." },
      { status: 429, headers: createRateLimitHeaders(rateLimit) }
    );
  }

  try {
    const body = await request.json();
    const parsed = submissionSchema.parse(body);
    const submission = await createSubmission({
      ...parsed,
      organizationName: user.organization.name,
      organizationSlug: user.organization.slug
    });

    await recordAuditEventSafely({
      action: "submission.created",
      category: "submission",
      summary: `${submission.releaseName} entered the review queue.`,
      actorId: user.id,
      organizationId: user.organization.id,
      targetType: "submission",
      targetId: submission.id,
      targetLabel: submission.releaseName,
      ...auditContext,
      metadata: {
        releaseType: submission.releaseType,
        slug: submission.slug,
        organizationSlug: submission.organization.slug
      }
    });

    return NextResponse.json({ submission }, { status: 201 });
  } catch (error) {
    if (error instanceof Error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ error: "Unable to create submission" }, { status: 400 });
  }
}
