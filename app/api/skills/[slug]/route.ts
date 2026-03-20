import {
  PUBLIC_JSON_CACHE_CONTROL,
  createConditionalJsonResponse,
  createMethodAwareJsonResponse
} from "@/lib/http-responses";
import { getPublishedSkillBySlug } from "@/lib/skill-resources";

export async function GET(
  request: Request,
  { params }: { params: { slug: string } }
) {
  const skill = await getPublishedSkillBySlug(params.slug);

  if (!skill) {
    return createMethodAwareJsonResponse(
      request,
      { error: "Skill not found" },
      {
        status: 404,
        headers: {
          "Cache-Control": "no-store"
        }
      }
    );
  }

  return createConditionalJsonResponse(request, skill, {
    cacheControl: PUBLIC_JSON_CACHE_CONTROL
  });
}

export async function HEAD(
  request: Request,
  context: { params: { slug: string } }
) {
  return GET(request, context);
}
