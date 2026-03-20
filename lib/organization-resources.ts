import "server-only";

import { Prisma, ResourceVersionStatus } from "@/generated/prisma/sqlite";

import {
  getCatalogSearchTag,
  getCatalogStatsTag,
  getOrganizationCatalogTag,
  getOrganizationCountTag,
  getOrganizationDirectoryTag,
  getOrganizationEntryTag,
  getOrganizationIdentityTag
} from "@/lib/cache-tags";
import { getOrganizationProfile } from "@/lib/catalog";
import { getAverageAuditScore, getAverageSkillScore } from "@/lib/data";
import { listPublishedDatasets } from "@/lib/dataset-resources";
import { listPublishedModels } from "@/lib/model-resources";
import { prisma } from "@/lib/prisma";
import { cachePublicData } from "@/lib/public-data-cache";
import { listPublishedSkills } from "@/lib/skill-resources";
import type {
  Dataset,
  Model,
  Organization as DirectoryOrganization,
  OrganizationCatalogSnapshot,
  OrganizationDirectoryEntry,
  OrganizationProfile,
  Skill
} from "@/lib/types";

const publishedOrganizationSelect = {
  id: true,
  slug: true,
  name: true,
  focus: true,
  summary: true,
  contactEmail: true,
  createdAt: true,
  updatedAt: true,
  _count: {
    select: {
      members: true
    }
  }
} satisfies Prisma.OrganizationSelect;

type PublishedOrganizationRecord = Prisma.OrganizationGetPayload<{
  select: typeof publishedOrganizationSelect;
}>;

type PublishedOrganizationResources = {
  models: Model[];
  datasets: Dataset[];
  skills: Skill[];
};

type ListPublishedOrganizationProfilesInput = {
  slugs?: string[];
};

const publishedOrganizationWhere = {
  resources: {
    some: {
      visibility: "public",
      lifecycleStatus: "published",
      currentPublishedVersion: {
        is: {
          status: ResourceVersionStatus.published
        }
      }
    }
  }
} satisfies Prisma.OrganizationWhereInput;

function normalize(value?: string | null) {
  return value?.trim().toLowerCase() ?? "";
}

function unique(values: string[]) {
  return Array.from(new Set(values.map((value) => value.trim()).filter(Boolean)));
}

function sortOrganizations(left: OrganizationDirectoryEntry, right: OrganizationDirectoryEntry) {
  return (
    right.ecosystemScore - left.ecosystemScore ||
    right.modelCount - left.modelCount ||
    right.skillCount - left.skillCount ||
    right.datasetCount - left.datasetCount ||
    left.name.localeCompare(right.name)
  );
}

function deriveFocus(record: PublishedOrganizationRecord, resources: PublishedOrganizationResources) {
  if (record.focus?.trim()) {
    return record.focus.trim();
  }

  const allTasks = resources.models.flatMap((model) => model.tasks);
  const allModalities = resources.models.flatMap((model) => model.modalities);

  if (allTasks.some((task) => ["Code Generation", "Code Review", "Agents"].includes(task))) {
    return "Code and agent systems";
  }

  if (allModalities.includes("Vision")) {
    return "Multimodal openness";
  }

  if (allTasks.some((task) => task.toLowerCase().includes("translation"))) {
    return "Multilingual foundation models";
  }

  if (resources.skills.length > 0 && resources.models.length === 0) {
    return "Open skills and workflow automation";
  }

  if (resources.datasets.length > 0 && resources.models.length === 0) {
    return "Data infrastructure and provenance";
  }

  return "Developer and community ecosystem";
}

function deriveSummary(record: PublishedOrganizationRecord, focus: string, resources: PublishedOrganizationResources) {
  if (record.summary?.trim()) {
    return record.summary.trim();
  }

  const parts = [
    resources.models.length > 0 ? `${resources.models.length} models` : null,
    resources.datasets.length > 0 ? `${resources.datasets.length} datasets` : null,
    resources.skills.length > 0 ? `${resources.skills.length} skills` : null
  ].filter(Boolean);

  if (parts.length > 0) {
    return `${record.name} publishes ${parts.join(", ")} with public release evidence for developers and community reviewers.`;
  }

  return `${record.name} builds ${focus.toLowerCase()} with transparent release workflows and reusable open infrastructure.`;
}

function deriveMission(record: PublishedOrganizationRecord, focus: string, resources: PublishedOrganizationResources) {
  const nouns = [
    resources.models.length > 0 ? "models" : null,
    resources.datasets.length > 0 ? "datasets" : null,
    resources.skills.length > 0 ? "skills" : null
  ].filter(Boolean);

  if (nouns.length > 0) {
    return `Advance ${focus.toLowerCase()} by shipping ${nouns.join(", ")} with inspectable code, reproducible assets, and community-auditable governance.`;
  }

  return `Advance ${focus.toLowerCase()} through releases that developers can inspect, reproduce, and extend together.`;
}

function deriveCommunity(resources: PublishedOrganizationResources) {
  if (resources.skills.length > 0 && resources.models.length > 0) {
    return "Publishes reusable workflow packages, release checks, and deployment-ready building blocks so the community can fork whole systems instead of isolated artifacts.";
  }

  if (resources.datasets.length > 0) {
    return "Maintains public provenance notes, correction loops, and contributor-friendly governance so downstream teams can trust and reuse the data supply chain.";
  }

  return "Runs in the open with reproducibility notes, public issue handling, and reusable tooling that other builders can adopt locally.";
}

function deriveRegions(profile: OrganizationProfile | undefined, resources: PublishedOrganizationResources) {
  const publishedRegions = resources.models.flatMap((model) => model.regions);
  const merged = unique([...(profile?.regions ?? []), ...publishedRegions]);

  return merged.length > 0 ? merged : ["Global"];
}

function buildOrganizationProfile(
  record: PublishedOrganizationRecord,
  organization: DirectoryOrganization,
  resources: PublishedOrganizationResources
): OrganizationProfile {
  const profile = getOrganizationProfile(record.slug);
  const maintainers = Math.max(profile?.maintainers ?? 0, record._count.members);

  return {
    website: profile?.website ?? (record.contactEmail ? `mailto:${record.contactEmail}` : ""),
    mission: profile?.mission ?? deriveMission(record, organization.focus, resources),
    community: profile?.community ?? deriveCommunity(resources),
    founded: profile?.founded ?? String(record.createdAt.getUTCFullYear()),
    maintainers,
    regions: deriveRegions(profile, resources)
  };
}

function buildOrganizationEntry(
  record: PublishedOrganizationRecord,
  resources: PublishedOrganizationResources
): OrganizationDirectoryEntry {
  const focus = deriveFocus(record, resources);
  const summary = deriveSummary(record, focus, resources);
  const scores = [
    ...resources.models.map((model) => getAverageAuditScore(model)),
    ...resources.datasets.map((dataset) => dataset.documentationScore),
    ...resources.skills.map((skill) => getAverageSkillScore(skill))
  ];
  const ecosystemScore = scores.length > 0
    ? Math.round(scores.reduce((total, score) => total + score, 0) / scores.length)
    : 0;
  const organization: DirectoryOrganization = {
    slug: record.slug,
    name: record.name,
    focus,
    verifiedModels: resources.models.length,
    verifiedDatasets: resources.datasets.length,
    summary
  };
  const profile = buildOrganizationProfile(record, organization, resources);

  return {
    ...organization,
    ...profile,
    modelCount: resources.models.length,
    datasetCount: resources.datasets.length,
    skillCount: resources.skills.length,
    ecosystemScore
  };
}

function buildCatalogSnapshot(
  record: PublishedOrganizationRecord,
  resources: PublishedOrganizationResources
): OrganizationCatalogSnapshot {
  const entry = buildOrganizationEntry(record, resources);

  return {
    organization: {
      slug: entry.slug,
      name: entry.name,
      focus: entry.focus,
      verifiedModels: entry.verifiedModels,
      verifiedDatasets: entry.verifiedDatasets,
      summary: entry.summary
    },
    profile: {
      website: entry.website,
      mission: entry.mission,
      community: entry.community,
      founded: entry.founded,
      maintainers: entry.maintainers,
      regions: entry.regions
    },
    models: resources.models,
    datasets: resources.datasets,
    skills: resources.skills,
    ecosystemScore: entry.ecosystemScore
  };
}

function createEmptyResources(): PublishedOrganizationResources {
  return {
    models: [],
    datasets: [],
    skills: []
  };
}

function buildResourceMap(
  organizations: PublishedOrganizationRecord[],
  resources: {
    models: Model[];
    datasets: Dataset[];
    skills: Skill[];
  }
) {
  const resourceMap = new Map<string, PublishedOrganizationResources>();

  for (const organization of organizations) {
    resourceMap.set(organization.slug, createEmptyResources());
  }

  for (const model of resources.models) {
    if (!model.organizationSlug) {
      continue;
    }

    const bucket = resourceMap.get(model.organizationSlug);

    if (bucket) {
      bucket.models.push(model);
    }
  }

  for (const dataset of resources.datasets) {
    if (!dataset.organizationSlug) {
      continue;
    }

    const bucket = resourceMap.get(dataset.organizationSlug);

    if (bucket) {
      bucket.datasets.push(dataset);
    }
  }

  for (const skill of resources.skills) {
    if (!skill.organizationSlug) {
      continue;
    }

    const bucket = resourceMap.get(skill.organizationSlug);

    if (bucket) {
      bucket.skills.push(skill);
    }
  }

  return resourceMap;
}

function getListPublishedOrganizationProfilesTags(input: ListPublishedOrganizationProfilesInput) {
  const tags = [getOrganizationDirectoryTag(), getCatalogSearchTag()];

  if (input.slugs?.length) {
    tags.push(...input.slugs.map((slug) => getOrganizationEntryTag(slug)));
  }

  return tags;
}

async function listPublishedOrganizationRecords(input: ListPublishedOrganizationProfilesInput = {}) {
  return prisma.organization.findMany({
    where: {
      ...publishedOrganizationWhere,
      ...(input.slugs?.length
        ? {
            slug: {
              in: input.slugs
            }
          }
        : {})
    },
    select: publishedOrganizationSelect,
    orderBy: [{ updatedAt: "desc" }, { name: "asc" }]
  });
}

async function listPublishedOrganizationProfilesUncached(input: ListPublishedOrganizationProfilesInput = {}) {
  const [organizations, models, datasets, skills] = await Promise.all([
    listPublishedOrganizationRecords(input),
    listPublishedModels(),
    listPublishedDatasets(),
    listPublishedSkills()
  ]);
  const resourceMap = buildResourceMap(organizations, { models, datasets, skills });
  const entries = organizations.map((organization) => buildOrganizationEntry(organization, resourceMap.get(organization.slug) ?? createEmptyResources()));

  if (input.slugs?.length) {
    const order = new Map(input.slugs.map((slug, index) => [slug, index]));
    return entries.sort(
      (left, right) => (order.get(left.slug) ?? Number.MAX_SAFE_INTEGER) - (order.get(right.slug) ?? Number.MAX_SAFE_INTEGER)
    );
  }

  return entries.sort(sortOrganizations);
}

export async function listPublishedOrganizationProfiles(input: ListPublishedOrganizationProfilesInput = {}) {
  return cachePublicData({
    scope: "published-organizations:list",
    params: input,
    tags: getListPublishedOrganizationProfilesTags(input),
    load: () => listPublishedOrganizationProfilesUncached(input)
  });
}

async function getPublishedOrganizationDirectoryEntryUncached(slug: string) {
  const organization = await prisma.organization.findFirst({
    where: {
      slug,
      ...publishedOrganizationWhere
    },
    select: publishedOrganizationSelect
  });

  if (!organization) {
    return null;
  }

  const [models, datasets, skills] = await Promise.all([
    listPublishedModels({ organizationSlug: slug }),
    listPublishedDatasets({ organizationSlug: slug }),
    listPublishedSkills({ organizationSlug: slug })
  ]);

  return buildOrganizationEntry(organization, { models, datasets, skills });
}

export async function getPublishedOrganizationDirectoryEntry(slug: string) {
  return cachePublicData({
    scope: "published-organizations:detail",
    params: { slug },
    tags: [getOrganizationEntryTag(slug)],
    load: () => getPublishedOrganizationDirectoryEntryUncached(slug)
  });
}

async function getPublishedOrganizationCatalogSnapshotUncached(slug: string) {
  const organization = await prisma.organization.findFirst({
    where: {
      slug,
      ...publishedOrganizationWhere
    },
    select: publishedOrganizationSelect
  });

  if (!organization) {
    return null;
  }

  const [models, datasets, skills] = await Promise.all([
    listPublishedModels({ organizationSlug: slug }),
    listPublishedDatasets({ organizationSlug: slug }),
    listPublishedSkills({ organizationSlug: slug })
  ]);

  return buildCatalogSnapshot(organization, { models, datasets, skills });
}

export async function getPublishedOrganizationCatalogSnapshot(slug: string) {
  return cachePublicData({
    scope: "published-organizations:catalog",
    params: { slug },
    tags: [getOrganizationEntryTag(slug), getOrganizationCatalogTag(slug)],
    load: () => getPublishedOrganizationCatalogSnapshotUncached(slug)
  });
}

async function resolvePublishedOrganizationIdentityUncached(value?: string | null) {
  const normalized = normalize(value);

  if (!normalized) {
    return null;
  }

  const organizations = await prisma.organization.findMany({
    where: publishedOrganizationWhere,
    select: {
      slug: true,
      name: true
    }
  });

  return organizations.find(
    (organization) => normalize(organization.slug) === normalized || normalize(organization.name) === normalized
  ) ?? null;
}

export async function resolvePublishedOrganizationIdentity(value?: string | null) {
  return cachePublicData({
    scope: "published-organizations:identity",
    params: { value: value ?? null },
    tags: [getOrganizationIdentityTag(), getOrganizationDirectoryTag()],
    load: () => resolvePublishedOrganizationIdentityUncached(value)
  });
}

async function countPublishedOrganizationsUncached() {
  return prisma.organization.count({
    where: publishedOrganizationWhere
  });
}

export async function countPublishedOrganizations() {
  return cachePublicData({
    scope: "published-organizations:count",
    tags: [getOrganizationCountTag(), getCatalogStatsTag()],
    load: () => countPublishedOrganizationsUncached()
  });
}

export async function listPublishedOrganizationRouteEntries() {
  return prisma.organization.findMany({
    where: publishedOrganizationWhere,
    select: {
      slug: true,
      updatedAt: true
    },
    orderBy: [{ updatedAt: "desc" }, { slug: "asc" }]
  });
}
