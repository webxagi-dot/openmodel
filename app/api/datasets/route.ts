import {
  PUBLIC_JSON_CACHE_CONTROL,
  createConditionalJsonResponse
} from "@/lib/http-responses";
import { listPublishedDatasets } from "@/lib/dataset-resources";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const limitParam = searchParams.get("limit");
  const limit = limitParam ? Number(limitParam) : undefined;
  const query = searchParams.get("q")?.trim().toLowerCase();
  const organizationSlug = searchParams.get("organization") || undefined;
  const modality = searchParams.get("modality");
  const domain = searchParams.get("domain");

  const datasets = await listPublishedDatasets({ organizationSlug });
  const filteredDatasets = datasets.filter((dataset) => {
    const matchesQuery = !query
      || [dataset.name, dataset.organization, dataset.summary, dataset.provenance, ...dataset.modalities, ...dataset.domains]
        .join(" ")
        .toLowerCase()
        .includes(query);
    const matchesModality = !modality || dataset.modalities.includes(modality);
    const matchesDomain = !domain || dataset.domains.includes(domain);

    return matchesQuery && matchesModality && matchesDomain;
  });
  const limitedDatasets = Number.isFinite(limit) && limit && limit > 0 ? filteredDatasets.slice(0, limit) : filteredDatasets;

  return createConditionalJsonResponse(
    request,
    {
      count: limitedDatasets.length,
      filters: {
        q: searchParams.get("q"),
        organization: searchParams.get("organization"),
        modality,
        domain,
        limit: Number.isFinite(limit) ? limit : undefined
      },
      datasets: limitedDatasets
    },
    {
      cacheControl: PUBLIC_JSON_CACHE_CONTROL
    }
  );
}

export async function HEAD(request: Request) {
  return GET(request);
}
