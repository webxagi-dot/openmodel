import {
  PUBLIC_JSON_CACHE_CONTROL,
  createConditionalJsonResponse,
  createMethodAwareJsonResponse
} from "@/lib/http-responses";
import { getModelDeploymentBundle } from "@/lib/deployments";

export async function GET(
  request: Request,
  { params }: { params: { slug: string } }
) {
  const bundle = await getModelDeploymentBundle(params.slug);

  if (!bundle) {
    return createMethodAwareJsonResponse(
      request,
      { error: "Model deployment bundle not found" },
      {
        status: 404,
        headers: {
          "Cache-Control": "no-store"
        }
      }
    );
  }

  return createConditionalJsonResponse(request, bundle, {
    cacheControl: PUBLIC_JSON_CACHE_CONTROL
  });
}

export async function HEAD(
  request: Request,
  context: { params: { slug: string } }
) {
  return GET(request, context);
}
