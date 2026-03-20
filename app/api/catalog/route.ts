import {
  PUBLIC_JSON_CACHE_CONTROL,
  createConditionalJsonResponse
} from "@/lib/http-responses";
import { filterCatalogSnapshot, getCatalogStatsSnapshot } from "@/lib/catalog-resources";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const limitParam = searchParams.get("limit");
  const limit = limitParam ? Number(limitParam) : undefined;
  const filters = {
    q: searchParams.get("q"),
    type: searchParams.get("type"),
    organization: searchParams.get("organization"),
    task: searchParams.get("task"),
    category: searchParams.get("category"),
    runtime: searchParams.get("runtime"),
    model: searchParams.get("model"),
    focus: searchParams.get("focus"),
    limit: Number.isFinite(limit) ? limit : undefined
  };
  const [stats, catalog] = await Promise.all([getCatalogStatsSnapshot(), filterCatalogSnapshot(filters)]);

  return createConditionalJsonResponse(
    request,
    {
      stats,
      filtered: {
        models: catalog.models.length,
        datasets: catalog.datasets.length,
        skills: catalog.skills.length,
        organizations: catalog.organizations.length,
        benchmarks: catalog.benchmarks.length
      },
      filters,
      ...catalog
    },
    {
      cacheControl: PUBLIC_JSON_CACHE_CONTROL
    }
  );
}

export async function HEAD(request: Request) {
  return GET(request);
}
