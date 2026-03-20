import {
  PUBLIC_JSON_CACHE_CONTROL,
  createConditionalJsonResponse,
  createMethodAwareJsonResponse
} from "@/lib/http-responses";
import { getPublishedDatasetBySlug } from "@/lib/dataset-resources";

export async function GET(
  request: Request,
  { params }: { params: { slug: string } }
) {
  const dataset = await getPublishedDatasetBySlug(params.slug);

  if (!dataset) {
    return createMethodAwareJsonResponse(
      request,
      { error: "Dataset not found" },
      {
        status: 404,
        headers: {
          "Cache-Control": "no-store"
        }
      }
    );
  }

  return createConditionalJsonResponse(request, dataset, {
    cacheControl: PUBLIC_JSON_CACHE_CONTROL
  });
}

export async function HEAD(
  request: Request,
  context: { params: { slug: string } }
) {
  return GET(request, context);
}
