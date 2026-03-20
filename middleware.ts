import { NextRequest, NextResponse } from "next/server";

function getRequestId(request: NextRequest) {
  return request.headers.get("x-request-id")?.trim() || crypto.randomUUID();
}

export function middleware(request: NextRequest) {
  const requestId = getRequestId(request);
  const requestHeaders = new Headers(request.headers);

  requestHeaders.set("x-request-id", requestId);

  const response = NextResponse.next({
    request: {
      headers: requestHeaders
    }
  });

  response.headers.set("x-request-id", requestId);

  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\..*).*)"]
};
