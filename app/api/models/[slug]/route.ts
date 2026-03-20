import {
  PUBLIC_JSON_CACHE_CONTROL,
  createConditionalJsonResponse,
  createMethodAwareJsonResponse
} from "@/lib/http-responses";
import { getPublishedModelBySlug } from "@/lib/model-resources";

export async function GET(
  request: Request,
  { params }: { params: { slug: string } }
) {
  const model = await getPublishedModelBySlug(params.slug);

  if (!model) {
    return createMethodAwareJsonResponse(
      request,
      { error: "Model not found" },
      {
        status: 404,
        headers: {
          "Cache-Control": "no-store"
        }
      }
    );
  }

  return createConditionalJsonResponse(request, model, {
    cacheControl: PUBLIC_JSON_CACHE_CONTROL
  });
}

export async function HEAD(
  request: Request,
  context: { params: { slug: string } }
) {
  return GET(request, context);
}
