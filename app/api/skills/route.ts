import {
  PUBLIC_JSON_CACHE_CONTROL,
  createConditionalJsonResponse
} from "@/lib/http-responses";
import { listPublishedSkills } from "@/lib/skill-resources";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const query = searchParams.get("q")?.trim().toLowerCase();
  const category = searchParams.get("category");
  const runtime = searchParams.get("runtime");
  const model = searchParams.get("model");
  const organization = searchParams.get("organization") || undefined;

  const skills = await listPublishedSkills({
    organizationSlug: organization,
    supportedModelSlug: model || undefined
  });

  const filteredSkills = skills.filter((skill) => {
    const matchesQuery = !query
      || [skill.name, skill.organization, skill.summary, ...skill.categories, ...skill.runtimes]
        .join(" ")
        .toLowerCase()
        .includes(query);
    const matchesCategory = !category || skill.categories.includes(category);
    const matchesRuntime = !runtime || skill.runtimes.includes(runtime);

    return matchesQuery && matchesCategory && matchesRuntime;
  });

  return createConditionalJsonResponse(
    request,
    {
      count: filteredSkills.length,
      filters: {
        q: searchParams.get("q"),
        category,
        runtime,
        model,
        organization: searchParams.get("organization")
      },
      skills: filteredSkills
    },
    {
      cacheControl: PUBLIC_JSON_CACHE_CONTROL
    }
  );
}

export async function HEAD(request: Request) {
  return GET(request);
}
