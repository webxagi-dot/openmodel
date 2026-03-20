function normalizeEntityTag(value: string) {
  return value.trim().replace(/^W\//, "");
}

export function matchesIfNoneMatch(etag: string, ifNoneMatchHeader?: string | null) {
  if (!ifNoneMatchHeader) {
    return false;
  }

  const normalizedHeader = ifNoneMatchHeader.trim();
  if (!normalizedHeader) {
    return false;
  }

  if (normalizedHeader === "*") {
    return true;
  }

  const normalizedEtag = normalizeEntityTag(etag);

  return normalizedHeader
    .split(",")
    .map((value) => normalizeEntityTag(value))
    .some((value) => value === normalizedEtag);
}

export function isRequestFresh(request: Request, etag?: string | null) {
  if (!etag) {
    return false;
  }

  return matchesIfNoneMatch(etag, request.headers.get("if-none-match"));
}

export function requestHasCookieHeader(request: Request) {
  return Boolean(request.headers.get("cookie")?.trim());
}
