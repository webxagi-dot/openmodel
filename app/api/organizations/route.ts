import {
  PUBLIC_JSON_CACHE_CONTROL,
  createConditionalJsonResponse
} from "@/lib/http-responses";
import { filterOrganizationsSnapshot } from "@/lib/catalog-resources";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);

  const organizations = await filterOrganizationsSnapshot({
    q: searchParams.get("q"),
    focus: searchParams.get("focus")
  });

  return createConditionalJsonResponse(
    request,
    {
      count: organizations.length,
      organizations
    },
    {
      cacheControl: PUBLIC_JSON_CACHE_CONTROL
    }
  );
}

export async function HEAD(request: Request) {
  return GET(request);
}
