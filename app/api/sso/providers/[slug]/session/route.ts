import { NextResponse } from "next/server";

import {
  createSessionForUser,
  getDefaultRouteForUser,
  serializeAuthUser,
  sessionCookieName
} from "@/lib/auth";
import { authenticateWithProviderAccount } from "@/lib/sso";
import { enforceTrustedWriteRequest } from "@/lib/request-security";
import { ssoSessionSchema } from "@/lib/validation";

export async function POST(
  request: Request,
  { params }: { params: { slug: string } }
) {
  const trustedWriteResponse = await enforceTrustedWriteRequest(request);

  if (trustedWriteResponse) {
    return trustedWriteResponse;
  }

  try {
    const body = await request.json();
    const parsed = ssoSessionSchema.parse(body);
    const account = await authenticateWithProviderAccount(params.slug, parsed.providerAccountId);

    if (!account) {
      return NextResponse.json({ error: "Unable to sign in with this provider account" }, { status: 401 });
    }

    const session = await createSessionForUser(account.user.id);
    const response = NextResponse.json({
      user: serializeAuthUser(account.user),
      redirectTo: getDefaultRouteForUser(account.user)
    });

    response.cookies.set({
      name: sessionCookieName,
      value: session.token,
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      expires: session.expiresAt
    });

    return response;
  } catch (error) {
    if (error instanceof Error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ error: "Unable to sign in with SSO" }, { status: 400 });
  }
}
