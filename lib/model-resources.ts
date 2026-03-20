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
import type {
  AuditDimension,
  EvaluationResult,
  FileArtifact,
  GovernanceItem,
  Model,
  TrainingStage
} from "@/lib/types";

const publishedModelInclude = {
  organization: {
    select: {
      id: true,
      slug: true,
      name: true
    }
  },
  currentPublishedVersion: {
    include: {
      modelProfile: true
    }
  }
} satisfies Prisma.ResourceInclude;

type PublishedModelResource = Prisma.ResourceGetPayload<{
  include: typeof publishedModelInclude;
}>;

type ListPublishedModelsInput = {
  organizationSlug?: string;
  limit?: number;
  slugs?: string[];
};

type CountPublishedModelsInput = {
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

function serializePublishedModel(resource: PublishedModelResource): Model | null {
  const version = resource.currentPublishedVersion;
  const profile = version?.modelProfile;

  if (!version || !profile || version.status !== ResourceVersionStatus.published) {
    return null;
  }

  return {
    slug: resource.slug,
    name: version.title,
    organization: resource.organization.name,
    organizationSlug: resource.organization.slug,
    summary: version.summary,
    description: version.description,
    modalities: parseJsonArray<string>(profile.modalitiesJson, []),
    tasks: parseJsonArray<string>(profile.tasksJson, []),
    params: profile.params,
    contextWindow: profile.contextWindow,
    updatedAt: toDateLabel(version.publishedAt ?? version.updatedAt),
    downloads: profile.downloads,
    license: profile.license,
    opennessTier: profile.opennessTier,
    datasets: parseJsonArray<string>(profile.datasetsJson, []),
    regions: parseJsonArray<string>(profile.regionsJson, []),
    audit: parseJsonArray<AuditDimension>(profile.auditJson, []),
    evaluations: parseJsonArray<EvaluationResult>(profile.evaluationsJson, []),
    trainingRecipe: parseJsonArray<TrainingStage>(profile.trainingRecipeJson, []),
    governance: parseJsonArray<GovernanceItem>(profile.governanceJson, []),
    artifacts: parseJsonArray<FileArtifact>(profile.artifactsJson, []),
    highlights: parseJsonArray<string>(profile.highlightsJson, [])
  };
}

function getListPublishedModelsTags(input: ListPublishedModelsInput) {
  const tags = [getResourceListTag("model"), getCatalogSearchTag()];

  if (input.organizationSlug) {
    tags.push(getOrganizationCatalogTag(input.organizationSlug));
  }

  if (input.slugs?.length) {
    tags.push(...input.slugs.map((slug) => getResourceDetailTag("model", slug)));
  }

  return tags;
}

async function listPublishedModelsUncached(input: ListPublishedModelsInput = {}) {
  const resources = await prisma.resource.findMany({
    where: {
      resourceType: CatalogResourceType.model,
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
    include: publishedModelInclude,
    orderBy: [{ slug: "asc" }]
  });

  const models = resources
    .map(serializePublishedModel)
    .filter(Boolean) as Model[];

  if (input.slugs?.length) {
    const order = new Map(input.slugs.map((slug, index) => [slug, index]));
    models.sort((left, right) => (order.get(left.slug) ?? Number.MAX_SAFE_INTEGER) - (order.get(right.slug) ?? Number.MAX_SAFE_INTEGER));
  } else {
    models.sort((left, right) => right.updatedAt.localeCompare(left.updatedAt) || left.name.localeCompare(right.name));
  }

  return input.limit ? models.slice(0, input.limit) : models;
}

export async function listPublishedModels(input: ListPublishedModelsInput = {}) {
  return cachePublicData({
    scope: "published-models:list",
    params: input,
    tags: getListPublishedModelsTags(input),
    load: () => listPublishedModelsUncached(input)
  });
}

async function countPublishedModelsUncached(input: CountPublishedModelsInput = {}) {
  return prisma.resource.count({
    where: {
      resourceType: CatalogResourceType.model,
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

export async function countPublishedModels(input: CountPublishedModelsInput = {}) {
  return cachePublicData({
    scope: "published-models:count",
    params: input,
    tags: [
      getResourceCountTag("model"),
      getCatalogStatsTag(),
      ...(input.organizationSlug ? [getOrganizationCatalogTag(input.organizationSlug)] : [])
    ],
    load: () => countPublishedModelsUncached(input)
  });
}

async function getPublishedModelBySlugUncached(slug: string) {
  const resource = await prisma.resource.findFirst({
    where: {
      slug,
      resourceType: CatalogResourceType.model,
      visibility: "public",
      lifecycleStatus: "published",
      currentPublishedVersion: {
        is: {
          status: ResourceVersionStatus.published
        }
      }
    },
    include: publishedModelInclude
  });

  return resource ? serializePublishedModel(resource) : null;
}

export async function getPublishedModelBySlug(slug: string) {
  return cachePublicData({
    scope: "published-models:detail",
    params: { slug },
    tags: [getResourceDetailTag("model", slug)],
    load: () => getPublishedModelBySlugUncached(slug)
  });
}
