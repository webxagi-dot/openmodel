import {
  PUBLIC_JSON_CACHE_CONTROL,
  createConditionalJsonResponse,
  createMethodAwareJsonResponse
} from "@/lib/http-responses";
import { getPublishedSkillManifest } from "@/lib/skill-resources";

export async function GET(
  request: Request,
  { params }: { params: { slug: string } }
) {
  const manifest = await getPublishedSkillManifest(params.slug);

  if (!manifest) {
    return createMethodAwareJsonResponse(
      request,
      { error: "Skill manifest not found" },
      {
        status: 404,
        headers: {
          "Cache-Control": "no-store"
        }
      }
    );
  }

  return createConditionalJsonResponse(request, manifest, {
    cacheControl: PUBLIC_JSON_CACHE_CONTROL
  });
}

export async function HEAD(
  request: Request,
  context: { params: { slug: string } }
) {
  return GET(request, context);
}
