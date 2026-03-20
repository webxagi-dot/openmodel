import {
  PUBLIC_JSON_CACHE_CONTROL,
  createConditionalJsonResponse,
  createMethodAwareJsonResponse
} from "@/lib/http-responses";
import { getSkillDeploymentBundle } from "@/lib/deployments";

export async function GET(
  request: Request,
  { params }: { params: { slug: string } }
) {
  const bundle = await getSkillDeploymentBundle(params.slug);

  if (!bundle) {
    return createMethodAwareJsonResponse(
      request,
      { error: "Skill deployment bundle not found" },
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
