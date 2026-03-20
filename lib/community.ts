import { CatalogResourceType, FollowTargetType, Prisma } from "@/generated/prisma/sqlite";

import {
  getCatalogSearchTag,
  getCollectionDetailTag,
  getCollectionListTag,
  getDiscussionDetailTag,
  getDiscussionListTag
} from "@/lib/cache-tags";
import { listPublishedDatasets } from "@/lib/dataset-resources";
import { ensureFollow, listFollowerUserIds } from "@/lib/follows";
import { listPublishedModels } from "@/lib/model-resources";
import { createUserNotifications } from "@/lib/notifications";
import { listPublishedOrganizationProfiles } from "@/lib/organization-resources";
import { createPageInfo, normalizeLimit, normalizePage, type PageInfo } from "@/lib/pagination";
import { prisma } from "@/lib/prisma";
import { cachePublicData } from "@/lib/public-data-cache";
import { revalidateCollectionPathsAndTags, revalidateDiscussionPathsAndTags } from "@/lib/revalidation";
import { listPublishedSkills } from "@/lib/skill-resources";

const publicUserSelect = {
  id: true,
  name: true,
  email: true,
  title: true,
  role: true
} as const;

const collectionInclude = {
  owner: {
    select: publicUserSelect
  },
  items: {
    orderBy: [{ sortOrder: "asc" }, { id: "asc" }]
  }
} satisfies Prisma.CollectionInclude;

const discussionListInclude = {
  createdBy: {
    select: publicUserSelect
  },
  _count: {
    select: {
      posts: true
    }
  }
} satisfies Prisma.DiscussionThreadInclude;

const discussionThreadInclude = {
  createdBy: {
    select: publicUserSelect
  },
  posts: {
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    include: {
      author: {
        select: publicUserSelect
      }
    }
  },
  _count: {
    select: {
      posts: true
    }
  }
} satisfies Prisma.DiscussionThreadInclude;

export const publicCollectionSortOptions = ["featured", "recent"] as const;
export const publicDiscussionSortOptions = ["activity", "replies"] as const;

type PublicCollectionSort = (typeof publicCollectionSortOptions)[number];
type PublicDiscussionSort = (typeof publicDiscussionSortOptions)[number];

export type CollectionRecord = Prisma.CollectionGetPayload<{
  include: typeof collectionInclude;
}>;

export type DiscussionThreadListRecord = Prisma.DiscussionThreadGetPayload<{
  include: typeof discussionListInclude;
}>;

export type DiscussionThreadRecord = Prisma.DiscussionThreadGetPayload<{
  include: typeof discussionThreadInclude;
}>;

export type CommunityResource = {
  type: CatalogResourceType;
  slug: string;
  name: string;
  summary: string;
  href: string;
};

export type PublicCollectionItemRecord = Omit<CollectionRecord["items"][number], "createdAt"> & {
  createdAt: string;
  resource: CommunityResource | null;
};

export type PublicCollectionRecord = Omit<CollectionRecord, "createdAt" | "updatedAt" | "featuredAt" | "items"> & {
  createdAt: string;
  updatedAt: string;
  featuredAt: string | null;
  items: PublicCollectionItemRecord[];
  previewItems: CommunityResource[];
};

export type PublicDiscussionPostRecord = Omit<DiscussionThreadRecord["posts"][number], "createdAt" | "updatedAt"> & {
  createdAt: string;
  updatedAt: string;
};

export type PublicDiscussionThreadListRecord = Omit<DiscussionThreadListRecord, "createdAt" | "updatedAt" | "pinnedAt"> & {
  createdAt: string;
  updatedAt: string;
  pinnedAt: string | null;
  resource: CommunityResource | null;
};

export type PublicDiscussionThreadRecord = Omit<DiscussionThreadRecord, "createdAt" | "updatedAt" | "pinnedAt" | "posts"> & {
  createdAt: string;
  updatedAt: string;
  pinnedAt: string | null;
  posts: PublicDiscussionPostRecord[];
  resource: CommunityResource | null;
};

export type PublicCollectionPage = {
  collections: PublicCollectionRecord[];
  pageInfo: PageInfo;
  sort: PublicCollectionSort;
};

export type PublicDiscussionPage = {
  threads: PublicDiscussionThreadListRecord[];
  pageInfo: PageInfo;
  sort: PublicDiscussionSort;
};

type CollectionFilters = {
  q?: string | null;
  resourceType?: CatalogResourceType | null;
  resourceSlug?: string | null;
  featuredOnly?: boolean;
  ownerId?: string | null;
  includePrivate?: boolean;
  limit?: number;
  page?: number;
  sort?: string | null;
};

type PublicCollectionFilters = Omit<CollectionFilters, "ownerId" | "includePrivate">;

type DiscussionThreadFilters = {
  q?: string | null;
  resourceType?: CatalogResourceType | null;
  resourceSlug?: string | null;
  limit?: number;
  page?: number;
  sort?: string | null;
  pinnedOnly?: boolean;
};

type CollectionItemInput = {
  resourceType: CatalogResourceType;
  resourceSlug: string;
  note?: string;
};

type CreateCollectionInput = {
  slug: string;
  title: string;
  summary: string;
  description?: string;
  isPublic: boolean;
  userId: string;
  items: CollectionItemInput[];
};

type UpdateCollectionInput = {
  title: string;
  summary: string;
  description?: string;
  isPublic: boolean;
  userId: string;
  items: CollectionItemInput[];
};

type CreateDiscussionThreadInput = {
  title: string;
  body: string;
  resourceType: CatalogResourceType;
  resourceSlug: string;
  userId: string;
};

type CreateDiscussionPostInput = {
  body: string;
  threadId: string;
  userId: string;
};

function toIsoString(value?: Date | null) {
  return value ? value.toISOString() : null;
}

export function parsePublicCollectionSort(value?: string | null): PublicCollectionSort {
  return value === "recent" ? "recent" : "featured";
}

export function parsePublicDiscussionSort(value?: string | null): PublicDiscussionSort {
  return value === "replies" ? "replies" : "activity";
}

function buildCollectionWhere(filters: CollectionFilters): Prisma.CollectionWhereInput {
  const where: Prisma.CollectionWhereInput = {};

  if (!filters.includePrivate) {
    where.isPublic = true;
  }

  if (filters.ownerId) {
    where.ownerId = filters.ownerId;
  }

  if (filters.featuredOnly) {
    where.isFeatured = true;
  }

  if (filters.q) {
    where.OR = [
      { title: { contains: filters.q } },
      { summary: { contains: filters.q } },
      { description: { contains: filters.q } }
    ];
  }

  if (filters.resourceType || filters.resourceSlug) {
    where.items = {
      some: {
        ...(filters.resourceType ? { resourceType: filters.resourceType } : {}),
        ...(filters.resourceSlug ? { resourceSlug: filters.resourceSlug } : {})
      }
    };
  }

  return where;
}

function buildDiscussionWhere(filters: DiscussionThreadFilters): Prisma.DiscussionThreadWhereInput {
  const where: Prisma.DiscussionThreadWhereInput = {};

  if (filters.q) {
    where.OR = [{ title: { contains: filters.q } }, { body: { contains: filters.q } }];
  }

  if (filters.resourceType) {
    where.resourceType = filters.resourceType;
  }

  if (filters.resourceSlug) {
    where.resourceSlug = filters.resourceSlug;
  }

  if (filters.pinnedOnly) {
    where.isPinned = true;
  }

  return where;
}

function buildCollectionOrderBy(filters: CollectionFilters): Prisma.CollectionOrderByWithRelationInput[] {
  const sort = filters.includePrivate ? "recent" : parsePublicCollectionSort(filters.sort);

  if (sort === "recent") {
    return [{ updatedAt: "desc" }, { slug: "asc" }];
  }

  return [{ isFeatured: "desc" }, { featuredAt: "desc" }, { updatedAt: "desc" }, { slug: "asc" }];
}

function buildDiscussionOrderBy(filters: DiscussionThreadFilters): Prisma.DiscussionThreadOrderByWithRelationInput[] {
  const sort = parsePublicDiscussionSort(filters.sort);
  const prominence: Prisma.DiscussionThreadOrderByWithRelationInput[] = [
    { isPinned: "desc" },
    { pinnedAt: "desc" }
  ];

  if (sort === "replies") {
    return [...prominence, { posts: { _count: "desc" } }, { updatedAt: "desc" }, { id: "asc" }];
  }

  return [...prominence, { updatedAt: "desc" }, { id: "asc" }];
}

function getCollectionPagination(filters: CollectionFilters, totalCount: number) {
  return createPageInfo({
    page: normalizePage(filters.page),
    perPage: normalizeLimit(filters.limit) ?? 12,
    totalCount
  });
}

function getDiscussionPagination(filters: DiscussionThreadFilters, totalCount: number) {
  return createPageInfo({
    page: normalizePage(filters.page),
    perPage: normalizeLimit(filters.limit) ?? 12,
    totalCount
  });
}

function getCommunityResourceKey(resourceType: CatalogResourceType, resourceSlug: string) {
  return `${resourceType}:${resourceSlug}`;
}

function createCommunityResource(
  resourceType: CatalogResourceType,
  resource: { slug: string; name: string; summary: string },
  href: string
): CommunityResource {
  return {
    type: resourceType,
    slug: resource.slug,
    name: resource.name,
    summary: resource.summary,
    href
  };
}

function serializeCollectionItem(
  item: CollectionRecord["items"][number],
  resourceMap: Map<string, CommunityResource>
): PublicCollectionItemRecord {
  return {
    ...item,
    createdAt: item.createdAt.toISOString(),
    resource: resourceMap.get(getCommunityResourceKey(item.resourceType, item.resourceSlug)) ?? null
  };
}

function serializeCollectionRecord(
  collection: CollectionRecord,
  resourceMap: Map<string, CommunityResource>
): PublicCollectionRecord {
  return {
    ...collection,
    createdAt: collection.createdAt.toISOString(),
    updatedAt: collection.updatedAt.toISOString(),
    featuredAt: toIsoString(collection.featuredAt),
    items: collection.items.map((item) => serializeCollectionItem(item, resourceMap)),
    previewItems: collection.items.slice(0, 3).flatMap((item) => {
      const resource = resourceMap.get(getCommunityResourceKey(item.resourceType, item.resourceSlug));
      return resource ? [resource] : [];
    })
  };
}

function serializeDiscussionThreadListRecord(
  thread: DiscussionThreadListRecord,
  resource: CommunityResource | null
): PublicDiscussionThreadListRecord {
  return {
    ...thread,
    createdAt: thread.createdAt.toISOString(),
    updatedAt: thread.updatedAt.toISOString(),
    pinnedAt: toIsoString(thread.pinnedAt),
    resource
  };
}

function serializeDiscussionThreadRecord(
  thread: DiscussionThreadRecord,
  resource: CommunityResource | null
): PublicDiscussionThreadRecord {
  return {
    ...thread,
    createdAt: thread.createdAt.toISOString(),
    updatedAt: thread.updatedAt.toISOString(),
    pinnedAt: toIsoString(thread.pinnedAt),
    posts: thread.posts.map((post) => ({
      ...post,
      createdAt: post.createdAt.toISOString(),
      updatedAt: post.updatedAt.toISOString()
    })),
    resource
  };
}

function getPublicCollectionListTags() {
  return [getCollectionListTag(), getCatalogSearchTag()];
}

function getPublicDiscussionListTags() {
  return [getDiscussionListTag(), getCatalogSearchTag()];
}

async function normalizeCollectionItems(items: CollectionItemInput[]) {
  if (!items.length) {
    throw new Error("Collections must include at least one resource");
  }

  const seen = new Set<string>();
  const resourceMap = await resolveCommunityResources(items);

  return items.map((item, index) => {
    const key = getCommunityResourceKey(item.resourceType, item.resourceSlug);
    const resource = resourceMap.get(key);

    if (!resource) {
      throw new Error(`Resource not found: ${item.resourceType}/${item.resourceSlug}`);
    }

    if (seen.has(key)) {
      throw new Error("Collections cannot include the same resource more than once");
    }

    seen.add(key);

    return {
      resourceType: item.resourceType,
      resourceSlug: item.resourceSlug,
      note: item.note?.trim() || null,
      sortOrder: index
    };
  });
}

export function parseCatalogResourceType(value?: string | null) {
  switch (value) {
    case CatalogResourceType.model:
    case CatalogResourceType.dataset:
    case CatalogResourceType.skill:
    case CatalogResourceType.organization:
      return value;
    default:
      return null;
  }
}

export function getCatalogResourceLabel(resourceType: CatalogResourceType) {
  switch (resourceType) {
    case CatalogResourceType.model:
      return "Model";
    case CatalogResourceType.dataset:
      return "Dataset";
    case CatalogResourceType.skill:
      return "Skill";
    case CatalogResourceType.organization:
      return "Organization";
  }
}

export async function resolveCommunityResources(resources: Array<Pick<CollectionItemInput, "resourceType" | "resourceSlug">>) {
  const modelSlugs = Array.from(
    new Set(resources.filter((resource) => resource.resourceType === CatalogResourceType.model).map((resource) => resource.resourceSlug))
  );
  const datasetSlugs = Array.from(
    new Set(resources.filter((resource) => resource.resourceType === CatalogResourceType.dataset).map((resource) => resource.resourceSlug))
  );
  const skillSlugs = Array.from(
    new Set(resources.filter((resource) => resource.resourceType === CatalogResourceType.skill).map((resource) => resource.resourceSlug))
  );
  const organizationSlugs = Array.from(
    new Set(resources.filter((resource) => resource.resourceType === CatalogResourceType.organization).map((resource) => resource.resourceSlug))
  );

  const [models, datasets, skills, organizations] = await Promise.all([
    modelSlugs.length ? listPublishedModels({ slugs: modelSlugs }) : [],
    datasetSlugs.length ? listPublishedDatasets({ slugs: datasetSlugs }) : [],
    skillSlugs.length ? listPublishedSkills({ slugs: skillSlugs }) : [],
    organizationSlugs.length ? listPublishedOrganizationProfiles({ slugs: organizationSlugs }) : []
  ]);

  const resolved = new Map<string, CommunityResource>();

  for (const model of models) {
    resolved.set(
      getCommunityResourceKey(CatalogResourceType.model, model.slug),
      createCommunityResource(CatalogResourceType.model, model, `/models/${model.slug}`)
    );
  }

  for (const dataset of datasets) {
    resolved.set(
      getCommunityResourceKey(CatalogResourceType.dataset, dataset.slug),
      createCommunityResource(CatalogResourceType.dataset, dataset, `/datasets/${dataset.slug}`)
    );
  }

  for (const skill of skills) {
    resolved.set(
      getCommunityResourceKey(CatalogResourceType.skill, skill.slug),
      createCommunityResource(CatalogResourceType.skill, skill, `/skills/${skill.slug}`)
    );
  }

  for (const organization of organizations) {
    resolved.set(
      getCommunityResourceKey(CatalogResourceType.organization, organization.slug),
      createCommunityResource(
        CatalogResourceType.organization,
        {
          slug: organization.slug,
          name: organization.name,
          summary: organization.summary
        },
        `/organizations/${organization.slug}`
      )
    );
  }

  return resolved;
}

export async function resolveCommunityResource(
  resourceType: CatalogResourceType,
  resourceSlug: string
): Promise<CommunityResource | null> {
  const resources = await resolveCommunityResources([{ resourceType, resourceSlug }]);
  return resources.get(getCommunityResourceKey(resourceType, resourceSlug)) ?? null;
}

async function collectResourceFollowerUserIds(items: CollectionItemInput[], excludeUserId: string) {
  const resourceKeys = Array.from(new Set(items.map((item) => `${item.resourceType}:${item.resourceSlug}`)));
  const followerGroups = await Promise.all(
    resourceKeys.map(async (resourceKey) => {
      const [resourceType, resourceSlug] = resourceKey.split(":") as [CatalogResourceType, string];
      return listFollowerUserIds(resourceType as FollowTargetType, resourceSlug, excludeUserId);
    })
  );

  return Array.from(new Set(followerGroups.flat()));
}

async function notifyResourceFollowersForCollection(
  collection: CollectionRecord,
  items: CollectionItemInput[],
  userId: string
) {
  if (!collection.isPublic) {
    return;
  }

  const followerUserIds = await collectResourceFollowerUserIds(items, userId);

  if (!followerUserIds.length) {
    return;
  }

  await createUserNotifications({
    userIds: followerUserIds,
    title: `New collection published: ${collection.title}`,
    body: "A new public collection references resources you follow.",
    eventType: "resource_collection_published",
    actionUrl: `/collections/${collection.slug}`
  });
}

async function listCollectionsUncached(filters: CollectionFilters = {}) {
  const take = normalizeLimit(filters.limit);
  const page = normalizePage(filters.page);
  const skip = take ? (page - 1) * take : undefined;

  return prisma.collection.findMany({
    where: buildCollectionWhere(filters),
    include: collectionInclude,
    orderBy: buildCollectionOrderBy(filters),
    ...(take ? { take, skip } : {})
  });
}

export async function listCollections(filters: CollectionFilters = {}) {
  return listCollectionsUncached(filters);
}

async function getCollectionBySlugUncached(slug: string, viewerId?: string | null) {
  return prisma.collection.findFirst({
    where: viewerId
      ? {
          slug,
          OR: [{ isPublic: true }, { ownerId: viewerId }]
        }
      : {
          slug,
          isPublic: true
        },
    include: collectionInclude
  });
}

export async function getCollectionBySlug(slug: string, viewerId?: string | null) {
  return getCollectionBySlugUncached(slug, viewerId);
}

export async function getOwnedCollectionBySlug(slug: string, ownerId: string) {
  return prisma.collection.findFirst({
    where: {
      slug,
      ownerId
    },
    include: collectionInclude
  });
}

async function countCollectionsUncached(filters: CollectionFilters = {}) {
  return prisma.collection.count({
    where: buildCollectionWhere(filters)
  });
}

export async function countCollections(filters: CollectionFilters = {}) {
  return countCollectionsUncached(filters);
}

async function serializeCollections(collections: CollectionRecord[]) {
  const resourceMap = await resolveCommunityResources(collections.flatMap((collection) => collection.items));
  return collections.map((collection) => serializeCollectionRecord(collection, resourceMap));
}

async function listPublicCollectionsPageUncached(filters: PublicCollectionFilters = {}): Promise<PublicCollectionPage> {
  const totalCount = await countCollectionsUncached(filters);
  const pageInfo = getCollectionPagination(filters, totalCount);
  const collections = totalCount
    ? await listCollectionsUncached({
        ...filters,
        page: pageInfo.page,
        limit: pageInfo.perPage
      })
    : [];

  return {
    collections: await serializeCollections(collections),
    pageInfo,
    sort: parsePublicCollectionSort(filters.sort)
  };
}

export async function listPublicCollectionsPage(filters: PublicCollectionFilters = {}) {
  return cachePublicData({
    scope: "community:collections:page",
    params: filters,
    tags: getPublicCollectionListTags(),
    load: () => listPublicCollectionsPageUncached(filters)
  });
}

export async function listPublicCollections(filters: PublicCollectionFilters = {}) {
  return (await listPublicCollectionsPage(filters)).collections;
}

export async function countPublicCollections(filters: PublicCollectionFilters = {}) {
  return cachePublicData({
    scope: "community:collections:count",
    params: filters,
    tags: getPublicCollectionListTags(),
    load: () => countCollectionsUncached(filters)
  });
}

async function getPublicCollectionBySlugUncached(slug: string) {
  const collection = await getCollectionBySlugUncached(slug);

  if (!collection) {
    return null;
  }

  const resourceMap = await resolveCommunityResources(collection.items);
  return serializeCollectionRecord(collection, resourceMap);
}

export async function getPublicCollectionBySlug(slug: string) {
  return cachePublicData({
    scope: "community:collections:detail",
    params: { slug },
    tags: [getCollectionDetailTag(slug)],
    load: () => getPublicCollectionBySlugUncached(slug)
  });
}

export async function serializeCollectionsForPublicView(collections: CollectionRecord[]) {
  return serializeCollections(collections);
}

export async function serializeCollectionForPublicView(collection: CollectionRecord) {
  const resourceMap = await resolveCommunityResources(collection.items);
  return serializeCollectionRecord(collection, resourceMap);
}

export async function createCollection(input: CreateCollectionInput) {
  const existing = await prisma.collection.findUnique({
    where: { slug: input.slug },
    select: { id: true }
  });

  if (existing) {
    throw new Error("Collection slug is already taken");
  }

  const items = await normalizeCollectionItems(input.items);
  const collection = await prisma.collection.create({
    data: {
      slug: input.slug,
      title: input.title,
      summary: input.summary,
      description: input.description ?? null,
      isPublic: input.isPublic,
      ownerId: input.userId,
      items: {
        create: items
      }
    },
    include: collectionInclude
  });

  await ensureFollow(input.userId, FollowTargetType.collection, collection.slug);
  await notifyResourceFollowersForCollection(collection, input.items, input.userId);

  revalidateCollectionPathsAndTags(collection.slug);

  return collection;
}

export async function setCollectionFeaturedState(slug: string, isFeatured: boolean) {
  const existing = await prisma.collection.findUnique({
    where: { slug },
    include: collectionInclude
  });

  if (!existing) {
    throw new Error("Collection not found");
  }

  const collection = await prisma.collection.update({
    where: { slug },
    data: {
      isFeatured,
      featuredAt: isFeatured ? existing.featuredAt ?? new Date() : null
    },
    include: collectionInclude
  });

  revalidateCollectionPathsAndTags(collection.slug);

  return collection;
}

export async function updateCollection(slug: string, input: UpdateCollectionInput) {
  const existing = await prisma.collection.findUnique({
    where: { slug },
    select: {
      id: true,
      ownerId: true
    }
  });

  if (!existing) {
    throw new Error("Collection not found");
  }

  if (existing.ownerId !== input.userId) {
    throw new Error("You do not have access to edit this collection");
  }

  const items = await normalizeCollectionItems(input.items);
  const collection = await prisma.collection.update({
    where: { slug },
    data: {
      title: input.title,
      summary: input.summary,
      description: input.description ?? null,
      isPublic: input.isPublic,
      items: {
        deleteMany: {},
        create: items
      }
    },
    include: collectionInclude
  });

  await ensureFollow(input.userId, FollowTargetType.collection, collection.slug);

  if (collection.isPublic) {
    const followerUserIds = await listFollowerUserIds(FollowTargetType.collection, collection.slug, input.userId);

    if (followerUserIds.length) {
      await createUserNotifications({
        userIds: followerUserIds,
        title: `Collection updated: ${collection.title}`,
        body: `${collection.owner.name} updated a public collection you follow.`,
        eventType: "collection_updated",
        actionUrl: `/collections/${collection.slug}`
      });
    }
  }

  revalidateCollectionPathsAndTags(collection.slug);

  return collection;
}

async function listDiscussionThreadsUncached(filters: DiscussionThreadFilters = {}) {
  const take = normalizeLimit(filters.limit);
  const page = normalizePage(filters.page);
  const skip = take ? (page - 1) * take : undefined;

  return prisma.discussionThread.findMany({
    where: buildDiscussionWhere(filters),
    include: discussionListInclude,
    orderBy: buildDiscussionOrderBy(filters),
    ...(take ? { take, skip } : {})
  });
}

export async function listDiscussionThreads(filters: DiscussionThreadFilters = {}) {
  return listDiscussionThreadsUncached(filters);
}

async function getDiscussionThreadByIdUncached(id: string) {
  return prisma.discussionThread.findUnique({
    where: { id },
    include: discussionThreadInclude
  });
}

export async function getDiscussionThreadById(id: string) {
  return getDiscussionThreadByIdUncached(id);
}

async function countDiscussionThreadsUncached(filters: DiscussionThreadFilters = {}) {
  return prisma.discussionThread.count({
    where: buildDiscussionWhere(filters)
  });
}

export async function countDiscussionThreads(filters: DiscussionThreadFilters = {}) {
  return countDiscussionThreadsUncached(filters);
}

async function listPublicDiscussionThreadsPageUncached(filters: DiscussionThreadFilters = {}): Promise<PublicDiscussionPage> {
  const totalCount = await countDiscussionThreadsUncached(filters);
  const pageInfo = getDiscussionPagination(filters, totalCount);
  const threads = totalCount
    ? await listDiscussionThreadsUncached({
        ...filters,
        page: pageInfo.page,
        limit: pageInfo.perPage
      })
    : [];
  const resourceMap = await resolveCommunityResources(
    threads.map((thread) => ({
      resourceType: thread.resourceType,
      resourceSlug: thread.resourceSlug
    }))
  );

  return {
    threads: threads.map((thread) =>
      serializeDiscussionThreadListRecord(
        thread,
        resourceMap.get(getCommunityResourceKey(thread.resourceType, thread.resourceSlug)) ?? null
      )
    ),
    pageInfo,
    sort: parsePublicDiscussionSort(filters.sort)
  };
}

export async function listPublicDiscussionThreadsPage(filters: DiscussionThreadFilters = {}) {
  return cachePublicData({
    scope: "community:discussions:page",
    params: filters,
    tags: getPublicDiscussionListTags(),
    load: () => listPublicDiscussionThreadsPageUncached(filters)
  });
}

export async function listPublicDiscussionThreads(filters: DiscussionThreadFilters = {}) {
  return (await listPublicDiscussionThreadsPage(filters)).threads;
}

export async function countPublicDiscussionThreads(filters: DiscussionThreadFilters = {}) {
  return cachePublicData({
    scope: "community:discussions:count",
    params: filters,
    tags: getPublicDiscussionListTags(),
    load: () => countDiscussionThreadsUncached(filters)
  });
}

async function getPublicDiscussionThreadByIdUncached(id: string) {
  const thread = await getDiscussionThreadByIdUncached(id);

  if (!thread) {
    return null;
  }

  const resource = await resolveCommunityResource(thread.resourceType, thread.resourceSlug);
  return serializeDiscussionThreadRecord(thread, resource);
}

export async function getPublicDiscussionThreadById(id: string) {
  return cachePublicData({
    scope: "community:discussions:detail",
    params: { id },
    tags: [getDiscussionDetailTag(id)],
    load: () => getPublicDiscussionThreadByIdUncached(id)
  });
}

export async function serializeDiscussionThreadForPublicView(thread: DiscussionThreadRecord) {
  const resource = await resolveCommunityResource(thread.resourceType, thread.resourceSlug);
  return serializeDiscussionThreadRecord(thread, resource);
}

export async function setDiscussionThreadPinnedState(id: string, isPinned: boolean) {
  const existing = await prisma.discussionThread.findUnique({
    where: { id },
    include: discussionThreadInclude
  });

  if (!existing) {
    throw new Error("Discussion thread not found");
  }

  if (isPinned && !existing.isPinned) {
    const pinnedCount = await prisma.discussionThread.count({
      where: {
        isPinned: true
      }
    });

    if (pinnedCount >= 4) {
      throw new Error("Only 4 discussions can be pinned at once");
    }
  }

  const thread = await prisma.discussionThread.update({
    where: { id },
    data: {
      isPinned,
      pinnedAt: isPinned ? existing.pinnedAt ?? new Date() : null
    },
    include: discussionThreadInclude
  });

  revalidateDiscussionPathsAndTags(id);

  return thread;
}

export async function createDiscussionThread(input: CreateDiscussionThreadInput) {
  const resource = await resolveCommunityResource(input.resourceType, input.resourceSlug);

  if (!resource) {
    throw new Error("Resource not found for discussion thread");
  }

  const thread = await prisma.discussionThread.create({
    data: {
      title: input.title,
      body: input.body,
      resourceType: input.resourceType,
      resourceSlug: input.resourceSlug,
      createdById: input.userId
    },
    include: discussionThreadInclude
  });

  await ensureFollow(input.userId, FollowTargetType.discussion, thread.id);

  const followerUserIds = await listFollowerUserIds(
    input.resourceType as FollowTargetType,
    input.resourceSlug,
    input.userId
  );

  if (followerUserIds.length) {
    await createUserNotifications({
      userIds: followerUserIds,
      title: `New discussion: ${thread.title}`,
      body: `A public discussion started around ${resource.name}, which you follow.`,
      eventType: "resource_discussion_started",
      actionUrl: `/discussions/${thread.id}`
    });
  }

  revalidateDiscussionPathsAndTags(thread.id);

  return thread;
}

export async function createDiscussionPost(input: CreateDiscussionPostInput) {
  const thread = await prisma.discussionThread.findUnique({
    where: { id: input.threadId },
    select: {
      id: true,
      title: true,
      createdById: true
    }
  });

  if (!thread) {
    throw new Error("Discussion thread not found");
  }

  await prisma.discussionPost.create({
    data: {
      body: input.body,
      threadId: input.threadId,
      authorId: input.userId
    }
  });

  await prisma.discussionThread.update({
    where: { id: input.threadId },
    data: {
      updatedAt: new Date()
    }
  });

  await ensureFollow(input.userId, FollowTargetType.discussion, input.threadId);

  const watcherUserIds = await listFollowerUserIds(FollowTargetType.discussion, input.threadId, input.userId);
  const recipientUserIds = new Set(watcherUserIds);

  if (thread.createdById !== input.userId) {
    recipientUserIds.add(thread.createdById);
  }

  if (recipientUserIds.size > 0) {
    await createUserNotifications({
      userIds: Array.from(recipientUserIds),
      title: `New reply: ${thread.title}`,
      body: "A discussion you follow has a new reply.",
      eventType: "discussion_replied",
      actionUrl: `/discussions/${thread.id}`
    });
  }

  revalidateDiscussionPathsAndTags(input.threadId);

  return getDiscussionThreadById(input.threadId);
}

export async function getResourceCommunitySummary(
  resourceType: CatalogResourceType,
  resourceSlug: string
) {
  const [collections, discussions] = await Promise.all([
    countPublicCollections({ resourceType, resourceSlug }),
    countPublicDiscussionThreads({ resourceType, resourceSlug })
  ]);

  return {
    collections,
    discussions
  };
}
