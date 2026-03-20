import { NextResponse } from "next/server";

import { getCurrentUser } from "@/lib/auth";
import { requestHasCookieHeader } from "@/lib/http-cache";
import {
  countCollections,
  createCollection,
  listCollections,
  listPublicCollectionsPage,
  parseCatalogResourceType,
  parsePublicCollectionSort,
  serializeCollectionsForPublicView
} from "@/lib/community";
import {
  PUBLIC_JSON_CACHE_CONTROL,
  createConditionalJsonResponse,
  createPrivateJsonResponse
} from "@/lib/http-responses";
import { buildPageLinkHeader, createPageInfo, normalizeLimit, normalizePage } from "@/lib/pagination";
import { enforceTrustedWriteRequest } from "@/lib/request-security";
import { collectionCreateSchema } from "@/lib/validation";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const mine = searchParams.get("mine") === "true";
  const hasCookie = requestHasCookieHeader(request);
  const user = mine ? await getCurrentUser() : null;

  if (mine && !user) {
    return createPrivateJsonResponse(request, { error: "Sign in required" }, { status: 401 });
  }

  const page = normalizePage(searchParams.get("page"));
  const perPage = normalizeLimit(searchParams.get("per_page") ?? searchParams.get("limit"), 12, 50);
  const sort = parsePublicCollectionSort(searchParams.get("sort"));
  const filters = {
    q: searchParams.get("q"),
    resourceType: parseCatalogResourceType(searchParams.get("type")),
    resourceSlug: searchParams.get("slug"),
    featuredOnly: searchParams.get("featured") === "true",
    page,
    limit: perPage,
    sort
  };

  if (mine || hasCookie) {
    const privateFilters = {
      ...filters,
      ownerId: mine ? user?.id : undefined,
      includePrivate: mine
    };
    const totalCount = await countCollections(privateFilters);
    const pageInfo = createPageInfo({ page, perPage, totalCount });
    const collections = await serializeCollectionsForPublicView(
      await listCollections({
        ...privateFilters,
        page: pageInfo.page,
        limit: pageInfo.perPage
      })
    );

    return createPrivateJsonResponse(request, {
      count: pageInfo.totalCount,
      pageInfo,
      sort,
      collections
    });
  }

  const result = await listPublicCollectionsPage(filters);
  const linkHeader = buildPageLinkHeader(request.url, result.pageInfo);

  return createConditionalJsonResponse(
    request,
    {
      count: result.pageInfo.totalCount,
      pageInfo: result.pageInfo,
      sort: result.sort,
      collections: result.collections
    },
    {
      cacheControl: PUBLIC_JSON_CACHE_CONTROL,
      headers: linkHeader ? { Link: linkHeader } : undefined
    }
  );
}

export async function HEAD(request: Request) {
  return GET(request);
}

export async function POST(request: Request) {
  const trustedWriteResponse = await enforceTrustedWriteRequest(request);

  if (trustedWriteResponse) {
    return trustedWriteResponse;
  }

  const user = await getCurrentUser();

  if (!user) {
    return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  }

  try {
    const payload = collectionCreateSchema.parse(await request.json());
    const collection = await createCollection({
      ...payload,
      userId: user.id
    });

    return NextResponse.json({ collection }, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Unable to create collection" },
      { status: 400 }
    );
  }
}
