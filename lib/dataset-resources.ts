import "server-only";

import { CatalogResourceType, Prisma, ResourceVersionStatus } from "@/generated/prisma/sqlite";

import {
  getCatalogSearchTag,
  getCatalogStatsTag,
  getOrganizationCatalogTag,
  getResourceCountTag,
  getResourceDetailTag,
  getResourceListTag
} from "@/lib/cache-tags";
import { prisma } from "@/lib/prisma";
import { cachePublicData } from "@/lib/public-data-cache";
import type { Dataset, GovernanceItem } from "@/lib/types";

const publishedDatasetInclude = {
  organization: {
    select: {
      id: true,
      slug: true,
      name: true
    }
  },
  currentPublishedVersion: {
    include: {
      datasetProfile: true
    }
  }
} satisfies Prisma.ResourceInclude;

type PublishedDatasetResource = Prisma.ResourceGetPayload<{
  include: typeof publishedDatasetInclude;
}>;

type ListPublishedDatasetsInput = {
  organizationSlug?: string;
  limit?: number;
  slugs?: string[];
};

type CountPublishedDatasetsInput = {
  organizationSlug?: string;
};

function parseJsonArray<T>(value: string, fallback: T[]): T[] {
  try {
    const parsed = JSON.parse(value) as T[];
    return Array.isArray(parsed) ? parsed : fallback;
  } catch {
    return fallback;
  }
}

function toDateLabel(value?: Date | null) {
  return (value ?? new Date()).toISOString().slice(0, 10);
}

function serializePublishedDataset(resource: PublishedDatasetResource): Dataset | null {
  const version = resource.currentPublishedVersion;
  const profile = version?.datasetProfile;

  if (!version || !profile || version.status !== ResourceVersionStatus.published) {
    return null;
  }

  return {
    slug: resource.slug,
    name: version.title,
    organization: resource.organization.name,
    organizationSlug: resource.organization.slug,
    summary: version.summary,
    size: profile.size,
    license: profile.license,
    modalities: parseJsonArray<string>(profile.modalitiesJson, []),
    domains: parseJsonArray<string>(profile.domainsJson, []),
    documentationScore: profile.documentationScore,
    provenance: profile.provenance,
    updatedAt: toDateLabel(version.publishedAt ?? version.updatedAt),
    description: version.description,
    governance: parseJsonArray<GovernanceItem>(profile.governanceJson, [])
  };
}

function getListPublishedDatasetsTags(input: ListPublishedDatasetsInput) {
  const tags = [getResourceListTag("dataset"), getCatalogSearchTag()];

  if (input.organizationSlug) {
    tags.push(getOrganizationCatalogTag(input.organizationSlug));
  }

  if (input.slugs?.length) {
    tags.push(...input.slugs.map((slug) => getResourceDetailTag("dataset", slug)));
  }

  return tags;
}

async function listPublishedDatasetsUncached(input: ListPublishedDatasetsInput = {}) {
  const resources = await prisma.resource.findMany({
    where: {
      resourceType: CatalogResourceType.dataset,
      visibility: "public",
      lifecycleStatus: "published",
      ...(input.organizationSlug
        ? {
            organization: {
              slug: input.organizationSlug
            }
          }
        : {}),
      ...(input.slugs?.length
        ? {
            slug: {
              in: input.slugs
            }
          }
        : {}),
      currentPublishedVersion: {
        is: {
          status: ResourceVersionStatus.published
        }
      }
    },
    include: publishedDatasetInclude,
    orderBy: [{ slug: "asc" }]
  });

  const datasets = resources
    .map(serializePublishedDataset)
    .filter(Boolean) as Dataset[];

  if (input.slugs?.length) {
    const order = new Map(input.slugs.map((slug, index) => [slug, index]));
    datasets.sort((left, right) => (order.get(left.slug) ?? Number.MAX_SAFE_INTEGER) - (order.get(right.slug) ?? Number.MAX_SAFE_INTEGER));
  } else {
    datasets.sort((left, right) => right.updatedAt.localeCompare(left.updatedAt) || left.name.localeCompare(right.name));
  }

  return input.limit ? datasets.slice(0, input.limit) : datasets;
}

export async function listPublishedDatasets(input: ListPublishedDatasetsInput = {}) {
  return cachePublicData({
    scope: "published-datasets:list",
    params: input,
    tags: getListPublishedDatasetsTags(input),
    load: () => listPublishedDatasetsUncached(input)
  });
}

async function countPublishedDatasetsUncached(input: CountPublishedDatasetsInput = {}) {
  return prisma.resource.count({
    where: {
      resourceType: CatalogResourceType.dataset,
      visibility: "public",
      lifecycleStatus: "published",
      ...(input.organizationSlug
        ? {
            organization: {
              slug: input.organizationSlug
            }
          }
        : {}),
      currentPublishedVersion: {
        is: {
          status: ResourceVersionStatus.published
        }
      }
    }
  });
}

export async function countPublishedDatasets(input: CountPublishedDatasetsInput = {}) {
  return cachePublicData({
    scope: "published-datasets:count",
    params: input,
    tags: [
      getResourceCountTag("dataset"),
      getCatalogStatsTag(),
      ...(input.organizationSlug ? [getOrganizationCatalogTag(input.organizationSlug)] : [])
    ],
    load: () => countPublishedDatasetsUncached(input)
  });
}

async function getPublishedDatasetBySlugUncached(slug: string) {
  const resource = await prisma.resource.findFirst({
    where: {
      slug,
      resourceType: CatalogResourceType.dataset,
      visibility: "public",
      lifecycleStatus: "published",
      currentPublishedVersion: {
        is: {
          status: ResourceVersionStatus.published
        }
      }
    },
    include: publishedDatasetInclude
  });

  return resource ? serializePublishedDataset(resource) : null;
}

export async function getPublishedDatasetBySlug(slug: string) {
  return cachePublicData({
    scope: "published-datasets:detail",
    params: { slug },
    tags: [getResourceDetailTag("dataset", slug)],
    load: () => getPublishedDatasetBySlugUncached(slug)
  });
}
