import {
  PUBLIC_JSON_CACHE_CONTROL,
  createConditionalJsonResponse,
  createMethodAwareJsonResponse
} from "@/lib/http-responses";
import { getOrganizationCatalogSnapshot } from "@/lib/catalog-resources";

export async function GET(
  request: Request,
  { params }: { params: { slug: string } }
) {
  const organization = await getOrganizationCatalogSnapshot(params.slug);

  if (!organization) {
    return createMethodAwareJsonResponse(
      request,
      { error: "Organization not found" },
      {
        status: 404,
        headers: {
          "Cache-Control": "no-store"
        }
      }
    );
  }

  return createConditionalJsonResponse(request, organization, {
    cacheControl: PUBLIC_JSON_CACHE_CONTROL
  });
}

export async function HEAD(
  request: Request,
  context: { params: { slug: string } }
) {
  return GET(request, context);
}
