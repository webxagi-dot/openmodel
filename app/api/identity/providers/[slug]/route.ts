import { NextResponse } from "next/server";

import { getCurrentUser, hasPermission } from "@/lib/auth";
import { createPrivateJsonResponse } from "@/lib/http-responses";
import { enforceTrustedWriteRequest } from "@/lib/request-security";
import {
  getIdentityProviderBySlug,
  updateIdentityProviderConfig
} from "@/lib/sso";
import { identityProviderUpdateSchema } from "@/lib/validation";

export async function GET(
  request: Request,
  { params }: { params: { slug: string } }
) {
  const user = await getCurrentUser();

  if (!user || !hasPermission(user, "identity.manage")) {
    return createPrivateJsonResponse(request, { error: "Unauthorized" }, { status: user ? 403 : 401 });
  }

  const provider = await getIdentityProviderBySlug(params.slug);

  if (!provider) {
    return createPrivateJsonResponse(request, { error: "Provider not found" }, { status: 404 });
  }

  return createPrivateJsonResponse(request, { provider });
}

export async function HEAD(
  request: Request,
  context: { params: { slug: string } }
) {
  return GET(request, context);
}

export async function PATCH(
  request: Request,
  { params }: { params: { slug: string } }
) {
  const trustedWriteResponse = await enforceTrustedWriteRequest(request);

  if (trustedWriteResponse) {
    return trustedWriteResponse;
  }

  const user = await getCurrentUser();

  if (!user || !hasPermission(user, "identity.manage")) {
    return NextResponse.json({ error: "Unauthorized" }, { status: user ? 403 : 401 });
  }

  try {
    const body = await request.json();
    const parsed = identityProviderUpdateSchema.parse(body);
    const provider = await updateIdentityProviderConfig(params.slug, parsed);

    return NextResponse.json({ provider });
  } catch (error) {
    if (error instanceof Error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ error: "Unable to update provider" }, { status: 400 });
  }
}
