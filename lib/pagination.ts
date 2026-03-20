export type PageInfo = {
  page: number;
  perPage: number;
  totalCount: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
  nextPage: number | null;
  previousPage: number | null;
};

export function normalizePage(value?: number | string | null) {
  const parsed = typeof value === "number" ? value : Number(value ?? 1);

  if (!Number.isFinite(parsed) || parsed < 1) {
    return 1;
  }

  return Math.floor(parsed);
}

export function normalizeLimit(value?: number | string | null, fallback = 20, max = 50) {
  const parsed = typeof value === "number" ? value : Number(value ?? fallback);

  if (!Number.isFinite(parsed) || parsed < 1) {
    return fallback;
  }

  return Math.min(Math.floor(parsed), max);
}

export function createPageInfo(input: {
  page?: number | string | null;
  perPage?: number | string | null;
  totalCount: number;
}) {
  const perPage = normalizeLimit(input.perPage);
  const totalPages = input.totalCount > 0 ? Math.ceil(input.totalCount / perPage) : 0;
  const page = totalPages > 0 ? Math.min(normalizePage(input.page), totalPages) : 1;
  const hasNextPage = totalPages > 0 && page < totalPages;
  const hasPreviousPage = totalPages > 0 && page > 1;

  return {
    page,
    perPage,
    totalCount: input.totalCount,
    totalPages,
    hasNextPage,
    hasPreviousPage,
    nextPage: hasNextPage ? page + 1 : null,
    previousPage: hasPreviousPage ? page - 1 : null
  } satisfies PageInfo;
}

export function buildPageLinkHeader(
  requestUrl: string,
  pageInfo: Pick<PageInfo, "page" | "perPage" | "totalPages" | "nextPage" | "previousPage">
) {
  if (pageInfo.totalPages <= 1) {
    return null;
  }

  const createPageUrl = (page: number) => {
    const pageUrl = new URL(requestUrl);
    pageUrl.searchParams.set("page", String(page));
    pageUrl.searchParams.set("per_page", String(pageInfo.perPage));
    return pageUrl.toString();
  };

  const links: string[] = [];

  if (pageInfo.previousPage) {
    links.push(`<${createPageUrl(pageInfo.previousPage)}>; rel="prev"`);
  }

  if (pageInfo.nextPage) {
    links.push(`<${createPageUrl(pageInfo.nextPage)}>; rel="next"`);
  }

  if (pageInfo.page > 1) {
    links.push(`<${createPageUrl(1)}>; rel="first"`);
  }

  if (pageInfo.page < pageInfo.totalPages) {
    links.push(`<${createPageUrl(pageInfo.totalPages)}>; rel="last"`);
  }

  return links.length ? links.join(", ") : null;
}
