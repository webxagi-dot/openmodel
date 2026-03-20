import "server-only";

import {
  getCatalogSearchTag,
  getCatalogStatsTag,
  getOrganizationDirectoryTag,
  getOrganizationCatalogTag,
  getResourceListTag
} from "@/lib/cache-tags";
import { benchmarkRows } from "@/lib/data";
import { countPublishedDatasets, listPublishedDatasets } from "@/lib/dataset-resources";
import { countPublishedModels, listPublishedModels } from "@/lib/model-resources";
import {
  countPublishedOrganizations,
  getPublishedOrganizationCatalogSnapshot,
  listPublishedOrganizationProfiles,
  resolvePublishedOrganizationIdentity
} from "@/lib/organization-resources";
import { cachePublicData } from "@/lib/public-data-cache";
import { countPublishedSkills, listPublishedSkills } from "@/lib/skill-resources";
import type { OrganizationDirectoryEntry } from "@/lib/types";

type CatalogFilters = {
  q?: string | null;
  type?: string | null;
  organization?: string | null;
  task?: string | null;
  category?: string | null;
  runtime?: string | null;
  model?: string | null;
  focus?: string | null;
  limit?: number;
};

function normalize(value?: string | null) {
  return value?.trim().toLowerCase();
}

function matchesQuery(parts: string[], query?: string | null) {
  const normalized = normalize(query);

  if (!normalized) {
    return true;
  }

  return parts.join(" ").toLowerCase().includes(normalized);
}

export async function getOrganizationCatalogSnapshot(slug: string) {
  return getPublishedOrganizationCatalogSnapshot(slug);
}

export async function listOrganizationProfilesSnapshot(): Promise<OrganizationDirectoryEntry[]> {
  return listPublishedOrganizationProfiles();
}

async function getCatalogStatsSnapshotUncached() {
  const [modelCount, datasetCount, skillCount, organizationCount] = await Promise.all([
    countPublishedModels(),
    countPublishedDatasets(),
    countPublishedSkills(),
    countPublishedOrganizations()
  ]);

  return {
    models: modelCount,
    datasets: datasetCount,
    skills: skillCount,
    organizations: organizationCount,
    benchmarks: benchmarkRows.length
  };
}

export async function getCatalogStatsSnapshot() {
  return cachePublicData({
    scope: "catalog:stats",
    tags: [getCatalogStatsTag()],
    load: () => getCatalogStatsSnapshotUncached()
  });
}

async function filterOrganizationsSnapshotUncached(filters: CatalogFilters) {
  const organizations = await listOrganizationProfilesSnapshot();

  return organizations.filter((organization) => {
    const matchesFocus = !filters.focus || organization.focus === filters.focus;
    const queryMatch = matchesQuery(
      [
        organization.name,
        organization.focus,
        organization.summary,
        organization.mission,
        organization.community,
        ...organization.regions
      ],
      filters.q
    );

    return matchesFocus && queryMatch;
  });
}

export async function filterOrganizationsSnapshot(filters: CatalogFilters) {
  return cachePublicData({
    scope: "catalog:organizations-filter",
    params: filters,
    tags: [getCatalogSearchTag(), getOrganizationDirectoryTag()],
    load: () => filterOrganizationsSnapshotUncached(filters)
  });
}

async function filterCatalogSnapshotUncached(filters: CatalogFilters) {
  const normalizedType = normalize(filters.type);
  const limit = filters.limit && filters.limit > 0 ? filters.limit : undefined;
  const hasOrganizationFilter = Boolean(filters.organization?.trim());
  const resolvedOrganization = await resolvePublishedOrganizationIdentity(filters.organization);
  const organizationSlug = resolvedOrganization?.slug;
  const organizationName = resolvedOrganization?.name ?? filters.organization?.trim() ?? undefined;
  const [publishedModels, publishedDatasets, publishedSkills, filteredOrganizations] = await Promise.all([
    listPublishedModels(),
    listPublishedDatasets(),
    listPublishedSkills(),
    filterOrganizationsSnapshot(filters)
  ]);

  const filteredModels = publishedModels.filter((model) => {
    const matchesOrganization = !hasOrganizationFilter || model.organizationSlug === organizationSlug || model.organization === organizationName;
    const matchesTask = !filters.task || model.tasks.includes(filters.task);
    const queryMatch = matchesQuery(
      [model.name, model.organization, model.summary, ...model.tasks, ...model.modalities],
      filters.q
    );

    return matchesOrganization && matchesTask && queryMatch;
  });

  const filteredDatasets = publishedDatasets.filter((dataset) => {
    const matchesOrganization = !hasOrganizationFilter || dataset.organizationSlug === organizationSlug || dataset.organization === organizationName;
    const queryMatch = matchesQuery(
      [dataset.name, dataset.organization, dataset.summary, dataset.provenance, ...dataset.domains],
      filters.q
    );

    return matchesOrganization && queryMatch;
  });

  const filteredSkills = publishedSkills.filter((skill) => {
    const matchesOrganization = !hasOrganizationFilter || skill.organizationSlug === organizationSlug || skill.organization === organizationName;
    const matchesCategory = !filters.category || skill.categories.includes(filters.category);
    const matchesRuntime = !filters.runtime || skill.runtimes.includes(filters.runtime);
    const matchesModel = !filters.model || skill.supportedModels.includes(filters.model);
    const queryMatch = matchesQuery(
      [skill.name, skill.organization, skill.summary, ...skill.categories, ...skill.runtimes],
      filters.q
    );

    return matchesOrganization && matchesCategory && matchesRuntime && matchesModel && queryMatch;
  });

  const filteredBenchmarks = benchmarkRows.filter((row) => {
    const matchesOrganization = !hasOrganizationFilter || row.organization === organizationName;
    const queryMatch = matchesQuery([row.model, row.organization], filters.q);

    return matchesOrganization && queryMatch;
  });

  const includeModels = !normalizedType || normalizedType === "model" || normalizedType === "models";
  const includeDatasets = !normalizedType || normalizedType === "dataset" || normalizedType === "datasets";
  const includeSkills = !normalizedType || normalizedType === "skill" || normalizedType === "skills";
  const includeOrganizations = !normalizedType || normalizedType === "organization" || normalizedType === "organizations";

  const applyLimit = <T>(items: T[]) => (limit ? items.slice(0, limit) : items);

  return {
    models: includeModels ? applyLimit(filteredModels) : [],
    datasets: includeDatasets ? applyLimit(filteredDatasets) : [],
    skills: includeSkills ? applyLimit(filteredSkills) : [],
    organizations: includeOrganizations ? applyLimit(filteredOrganizations) : [],
    benchmarks: applyLimit(filteredBenchmarks)
  };
}

export async function filterCatalogSnapshot(filters: CatalogFilters) {
  const organizationSlug = filters.organization?.trim() || undefined;

  return cachePublicData({
    scope: "catalog:filter",
    params: filters,
    tags: [
      getCatalogSearchTag(),
      getResourceListTag("model"),
      getResourceListTag("dataset"),
      getResourceListTag("skill"),
      getOrganizationDirectoryTag(),
      ...(organizationSlug ? [getOrganizationCatalogTag(organizationSlug)] : [])
    ],
    load: () => filterCatalogSnapshotUncached(filters)
  });
}
