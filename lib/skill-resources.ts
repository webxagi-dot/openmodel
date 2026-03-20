import "server-only";

import { CatalogResourceType, Prisma, ResourceVersionStatus } from "@/generated/prisma/sqlite";

import {
  getCatalogSearchTag,
  getCatalogStatsTag,
  getOrganizationCatalogTag,
  getResourceCountTag,
  getResourceDetailTag,
  getResourceListTag,
  getSkillManifestTag,
  getSkillPackageTag
} from "@/lib/cache-tags";
import { getSkillPackage } from "@/lib/catalog";
import { prisma } from "@/lib/prisma";
import { cachePublicData } from "@/lib/public-data-cache";
import { buildGeneratedSkillPackageFromSubmission } from "@/lib/submission-publication";
import type {
  AuditDimension,
  FileArtifact,
  GovernanceItem,
  Skill,
  SkillExample,
  SkillManifest,
  SkillPackage
} from "@/lib/types";

const publishedSkillInclude = {
  organization: {
    select: {
      id: true,
      slug: true,
      name: true
    }
  },
  currentPublishedVersion: {
    include: {
      skillProfile: true
    }
  }
} satisfies Prisma.ResourceInclude;

const publishedSkillPackageInclude = {
  organization: {
    select: {
      slug: true,
      name: true
    }
  },
  currentPublishedVersion: {
    include: {
      skillProfile: true,
      sourceSubmission: {
        select: {
          submitterName: true,
          repositoryUrl: true,
          reviewedAt: true,
          updatedAt: true,
          artifacts: {
            orderBy: {
              createdAt: "asc"
            },
            select: {
              artifactType: true,
              url: true
            }
          }
        }
      }
    }
  }
} satisfies Prisma.ResourceInclude;

type PublishedSkillResource = Prisma.ResourceGetPayload<{
  include: typeof publishedSkillInclude;
}>;

type PublishedSkillPackageResource = Prisma.ResourceGetPayload<{
  include: typeof publishedSkillPackageInclude;
}>;

type ListPublishedSkillsInput = {
  organizationSlug?: string;
  limit?: number;
  slugs?: string[];
  supportedModelSlug?: string;
  relatedDatasetSlug?: string;
};

type CountPublishedSkillsInput = {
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

function serializePublishedSkill(resource: PublishedSkillResource): Skill | null {
  const version = resource.currentPublishedVersion;
  const profile = version?.skillProfile;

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
    categories: parseJsonArray<string>(profile.categoriesJson, []),
    runtimes: parseJsonArray<string>(profile.runtimesJson, []),
    supportedModels: parseJsonArray<string>(profile.supportedModelsJson, []),
    relatedDatasets: parseJsonArray<string>(profile.relatedDatasetsJson, []),
    updatedAt: toDateLabel(version.publishedAt ?? version.updatedAt),
    installs: profile.installs,
    license: profile.license,
    opennessTier: profile.opennessTier,
    audit: parseJsonArray<AuditDimension>(profile.auditJson, []),
    quickstart: parseJsonArray<string>(profile.quickstartJson, []),
    capabilities: parseJsonArray<string>(profile.capabilitiesJson, []),
    governance: parseJsonArray<GovernanceItem>(profile.governanceJson, []),
    artifacts: parseJsonArray<FileArtifact>(profile.artifactsJson, []),
    examples: parseJsonArray<SkillExample>(profile.examplesJson, [])
  };
}

function buildGeneratedSkillPackage(resource: PublishedSkillPackageResource): SkillPackage | null {
  const version = resource.currentPublishedVersion;
  const profile = version?.skillProfile;
  const sourceSubmission = version?.sourceSubmission;

  if (!version || !profile || !sourceSubmission) {
    return null;
  }

  const manifestPath =
    sourceSubmission.artifacts.find((artifact) => artifact.artifactType === "manifest")?.url ||
    `skills/${resource.slug}/skill.yaml`;
  const supportedModels = parseJsonArray<string>(profile.supportedModelsJson, []);

  return buildGeneratedSkillPackageFromSubmission({
    slug: resource.slug,
    organizationSlug: resource.organization.slug,
    submitterName: sourceSubmission.submitterName,
    repositoryUrl: sourceSubmission.repositoryUrl,
    manifestPath,
    version: version.version,
    publishedAt: version.publishedAt ?? sourceSubmission.reviewedAt ?? sourceSubmission.updatedAt,
    supportedModels
  });
}

function buildSkillManifest(skill: Skill, skillPackage: SkillPackage): SkillManifest {
  return {
    schemaVersion: "skill.openmodelhub/v1",
    slug: skill.slug,
    name: skill.name,
    version: skillPackage.latestVersion,
    organization: skill.organization,
    packageName: skillPackage.packageName,
    repositoryUrl: skillPackage.repositoryUrl,
    manifestPath: skillPackage.manifestPath,
    entrypoint: skillPackage.entrypoint,
    license: skill.license,
    runtimes: skill.runtimes,
    categories: skill.categories,
    capabilities: skill.capabilities,
    supportedModels: skill.supportedModels,
    relatedDatasets: skill.relatedDatasets,
    quickstart: skill.quickstart,
    inputs: skillPackage.inputs,
    outputs: skillPackage.outputs,
    artifacts: skill.artifacts,
    releases: skillPackage.releases
  };
}

function getListPublishedSkillsTags(input: ListPublishedSkillsInput) {
  const tags = [getResourceListTag("skill"), getCatalogSearchTag()];

  if (input.organizationSlug) {
    tags.push(getOrganizationCatalogTag(input.organizationSlug));
  }

  if (input.slugs?.length) {
    tags.push(...input.slugs.map((slug) => getResourceDetailTag("skill", slug)));
  }

  return tags;
}

async function listPublishedSkillsUncached(input: ListPublishedSkillsInput = {}) {
  const resources = await prisma.resource.findMany({
    where: {
      resourceType: CatalogResourceType.skill,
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
    include: publishedSkillInclude,
    orderBy: [{ slug: "asc" }]
  });

  let skills = resources
    .map(serializePublishedSkill)
    .filter(Boolean) as Skill[];

  if (input.supportedModelSlug) {
    skills = skills.filter((skill) => skill.supportedModels.includes(input.supportedModelSlug!));
  }

  if (input.relatedDatasetSlug) {
    skills = skills.filter((skill) => skill.relatedDatasets.includes(input.relatedDatasetSlug!));
  }

  if (input.slugs?.length) {
    const order = new Map(input.slugs.map((slug, index) => [slug, index]));
    skills.sort((left, right) => (order.get(left.slug) ?? Number.MAX_SAFE_INTEGER) - (order.get(right.slug) ?? Number.MAX_SAFE_INTEGER));
  } else {
    skills.sort((left, right) => right.updatedAt.localeCompare(left.updatedAt) || left.name.localeCompare(right.name));
  }

  return input.limit ? skills.slice(0, input.limit) : skills;
}

export async function listPublishedSkills(input: ListPublishedSkillsInput = {}) {
  return cachePublicData({
    scope: "published-skills:list",
    params: input,
    tags: getListPublishedSkillsTags(input),
    load: () => listPublishedSkillsUncached(input)
  });
}

async function countPublishedSkillsUncached(input: CountPublishedSkillsInput = {}) {
  return prisma.resource.count({
    where: {
      resourceType: CatalogResourceType.skill,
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

export async function countPublishedSkills(input: CountPublishedSkillsInput = {}) {
  return cachePublicData({
    scope: "published-skills:count",
    params: input,
    tags: [
      getResourceCountTag("skill"),
      getCatalogStatsTag(),
      ...(input.organizationSlug ? [getOrganizationCatalogTag(input.organizationSlug)] : [])
    ],
    load: () => countPublishedSkillsUncached(input)
  });
}

async function getPublishedSkillBySlugUncached(slug: string) {
  const resource = await prisma.resource.findFirst({
    where: {
      slug,
      resourceType: CatalogResourceType.skill,
      visibility: "public",
      lifecycleStatus: "published",
      currentPublishedVersion: {
        is: {
          status: ResourceVersionStatus.published
        }
      }
    },
    include: publishedSkillInclude
  });

  return resource ? serializePublishedSkill(resource) : null;
}

export async function getPublishedSkillBySlug(slug: string) {
  return cachePublicData({
    scope: "published-skills:detail",
    params: { slug },
    tags: [getResourceDetailTag("skill", slug)],
    load: () => getPublishedSkillBySlugUncached(slug)
  });
}

export function getPublishedSkillManifestForSkill(skill: Skill): SkillManifest | null {
  const skillPackage = getSkillPackage(skill.slug);

  if (!skillPackage) {
    return null;
  }

  return buildSkillManifest(skill, skillPackage);
}

async function getPublishedSkillPackageUncached(slug: string) {
  const resource = await prisma.resource.findFirst({
    where: {
      slug,
      resourceType: CatalogResourceType.skill,
      visibility: "public",
      lifecycleStatus: "published",
      currentPublishedVersion: {
        is: {
          status: ResourceVersionStatus.published
        }
      }
    },
    include: publishedSkillPackageInclude
  });

  if (!resource) {
    return null;
  }

  return buildGeneratedSkillPackage(resource) || getSkillPackage(slug);
}

export async function getPublishedSkillPackage(slug: string) {
  return cachePublicData({
    scope: "published-skills:package",
    params: { slug },
    tags: [getResourceDetailTag("skill", slug), getSkillPackageTag(slug)],
    load: () => getPublishedSkillPackageUncached(slug)
  });
}

async function getPublishedSkillManifestUncached(slug: string) {
  const [skill, skillPackage] = await Promise.all([getPublishedSkillBySlug(slug), getPublishedSkillPackage(slug)]);

  if (!skill || !skillPackage) {
    return null;
  }

  return buildSkillManifest(skill, skillPackage);
}

export async function getPublishedSkillManifest(slug: string) {
  return cachePublicData({
    scope: "published-skills:manifest",
    params: { slug },
    tags: [getResourceDetailTag("skill", slug), getSkillPackageTag(slug), getSkillManifestTag(slug)],
    load: () => getPublishedSkillManifestUncached(slug)
  });
}
