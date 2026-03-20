import { FollowTargetType } from "@/generated/prisma/sqlite";

import {
  getCollectionDetailTag,
  getCollectionListTag,
  getDiscussionDetailTag,
  getDiscussionListTag,
  getFollowSnapshotTag,
  getOrganizationEntryTag,
  getResourceDetailTag
} from "@/lib/cache-tags";
import { getPublishedOrganizationDirectoryEntry } from "@/lib/organization-resources";
import { getPublishedDatasetBySlug } from "@/lib/dataset-resources";
import { getPublishedModelBySlug } from "@/lib/model-resources";
import { prisma } from "@/lib/prisma";
import { cachePublicData } from "@/lib/public-data-cache";
import { revalidateFollowPathsAndTags } from "@/lib/revalidation";
import { getPublishedSkillBySlug } from "@/lib/skill-resources";

export type FollowTargetSummary = {
  title: string;
  summary: string;
  href: string;
  eyebrow: string;
  meta: string;
};

export type FollowSnapshot = {
  count: number;
  isFollowing: boolean;
  canFollow: boolean;
};

export type FollowedTargetView = FollowTargetSummary & {
  id: string;
  targetType: FollowTargetType;
  targetKey: string;
  followedAt: Date;
};

function truncateText(value: string, maxLength = 180) {
  const normalized = value.trim();

  if (normalized.length <= maxLength) {
    return normalized;
  }

  return `${normalized.slice(0, maxLength - 1).trimEnd()}…`;
}

function getPublicFollowTargetTags(targetType: FollowTargetType, targetKey: string) {
  switch (targetType) {
    case FollowTargetType.model:
      return [getResourceDetailTag("model", targetKey)];
    case FollowTargetType.dataset:
      return [getResourceDetailTag("dataset", targetKey)];
    case FollowTargetType.skill:
      return [getResourceDetailTag("skill", targetKey)];
    case FollowTargetType.organization:
      return [getOrganizationEntryTag(targetKey)];
    case FollowTargetType.collection:
      return [getCollectionListTag(), getCollectionDetailTag(targetKey)];
    case FollowTargetType.discussion:
      return [getDiscussionListTag(), getDiscussionDetailTag(targetKey)];
    default:
      return [];
  }
}

export function parseFollowTargetType(value?: string | null) {
  switch (value) {
    case FollowTargetType.model:
    case FollowTargetType.dataset:
    case FollowTargetType.skill:
    case FollowTargetType.organization:
    case FollowTargetType.collection:
    case FollowTargetType.discussion:
      return value;
    default:
      return null;
  }
}

async function resolveFollowTargetUncached(
  targetType: FollowTargetType,
  targetKey: string,
  viewerId?: string | null
): Promise<FollowTargetSummary | null> {
  if (targetType === FollowTargetType.model) {
    const model = await getPublishedModelBySlug(targetKey);

    return model
      ? {
          title: model.name,
          summary: model.summary,
          href: `/models/${model.slug}`,
          eyebrow: "Model",
          meta: `${model.organization} · ${model.params} · ${model.license}`
        }
      : null;
  }

  if (targetType === FollowTargetType.dataset) {
    const dataset = await getPublishedDatasetBySlug(targetKey);

    return dataset
      ? {
          title: dataset.name,
          summary: dataset.summary,
          href: `/datasets/${dataset.slug}`,
          eyebrow: "Dataset",
          meta: `${dataset.organization} · ${dataset.size} · ${dataset.license}`
        }
      : null;
  }

  if (targetType === FollowTargetType.skill) {
    const skill = await getPublishedSkillBySlug(targetKey);

    return skill
      ? {
          title: skill.name,
          summary: skill.summary,
          href: `/skills/${skill.slug}`,
          eyebrow: "Skill",
          meta: `${skill.organization} · ${skill.categories.join(" · ")} · ${skill.license}`
        }
      : null;
  }

  if (targetType === FollowTargetType.organization) {
    const organization = await getPublishedOrganizationDirectoryEntry(targetKey);

    return organization
      ? {
          title: organization.name,
          summary: organization.summary,
          href: `/organizations/${organization.slug}`,
          eyebrow: "Organization",
          meta: organization.focus
        }
      : null;
  }

  if (targetType === FollowTargetType.collection) {
    const collection = await prisma.collection.findFirst({
      where: viewerId
        ? {
            slug: targetKey,
            OR: [{ isPublic: true }, { ownerId: viewerId }]
          }
        : {
            slug: targetKey,
            isPublic: true
          },
      select: {
        id: true,
        slug: true,
        title: true,
        summary: true,
        isPublic: true,
        owner: {
          select: {
            name: true
          }
        },
        _count: {
          select: {
            items: true
          }
        }
      }
    });

    return collection
      ? {
          title: collection.title,
          summary: collection.summary,
          href: `/collections/${collection.slug}`,
          eyebrow: collection.isPublic ? "Collection" : "Private collection",
          meta: `${collection._count.items} items · ${collection.owner.name}`
        }
      : null;
  }

  const thread = await prisma.discussionThread.findUnique({
    where: { id: targetKey },
    select: {
      id: true,
      title: true,
      body: true,
      createdBy: {
        select: {
          name: true
        }
      },
      _count: {
        select: {
          posts: true
        }
      }
    }
  });

  return thread
    ? {
        title: thread.title,
        summary: truncateText(thread.body),
        href: `/discussions/${thread.id}`,
        eyebrow: "Discussion",
        meta: `${thread._count.posts} replies · ${thread.createdBy.name}`
      }
    : null;
}

export async function resolveFollowTarget(
  targetType: FollowTargetType,
  targetKey: string,
  viewerId?: string | null
): Promise<FollowTargetSummary | null> {
  if (viewerId) {
    return resolveFollowTargetUncached(targetType, targetKey, viewerId);
  }

  return cachePublicData({
    scope: "follows:target",
    params: { targetType, targetKey },
    tags: getPublicFollowTargetTags(targetType, targetKey),
    load: () => resolveFollowTargetUncached(targetType, targetKey)
  });
}

async function getAnonymousFollowSnapshotUncached(
  targetType: FollowTargetType,
  targetKey: string
): Promise<FollowSnapshot> {
  const count = await prisma.follow.count({
    where: {
      targetType,
      targetKey
    }
  });

  return {
    count,
    isFollowing: false,
    canFollow: false
  };
}

export async function getFollowSnapshot(
  targetType: FollowTargetType,
  targetKey: string,
  userId?: string | null
): Promise<FollowSnapshot> {
  if (!userId) {
    return cachePublicData({
      scope: "follows:snapshot",
      params: { targetType, targetKey },
      tags: [getFollowSnapshotTag(targetType, targetKey)],
      load: () => getAnonymousFollowSnapshotUncached(targetType, targetKey)
    });
  }

  const [count, follow] = await Promise.all([
    prisma.follow.count({
      where: {
        targetType,
        targetKey
      }
    }),
    prisma.follow.findUnique({
      where: {
        userId_targetType_targetKey: {
          userId,
          targetType,
          targetKey
        }
      },
      select: {
        id: true
      }
    })
  ]);

  return {
    count,
    isFollowing: Boolean(follow),
    canFollow: true
  };
}

export async function ensureFollow(userId: string, targetType: FollowTargetType, targetKey: string) {
  await prisma.follow.upsert({
    where: {
      userId_targetType_targetKey: {
        userId,
        targetType,
        targetKey
      }
    },
    update: {},
    create: {
      userId,
      targetType,
      targetKey
    }
  });

  revalidateFollowPathsAndTags(targetType, targetKey);
}

export async function followTarget(userId: string, targetType: FollowTargetType, targetKey: string) {
  const target = await resolveFollowTarget(targetType, targetKey, userId);

  if (!target) {
    throw new Error("Target not found");
  }

  await ensureFollow(userId, targetType, targetKey);
  return getFollowSnapshot(targetType, targetKey, userId);
}

export async function unfollowTarget(userId: string, targetType: FollowTargetType, targetKey: string) {
  await prisma.follow.deleteMany({
    where: {
      userId,
      targetType,
      targetKey
    }
  });

  revalidateFollowPathsAndTags(targetType, targetKey);

  return getFollowSnapshot(targetType, targetKey, userId);
}

export async function listFollowerUserIds(
  targetType: FollowTargetType,
  targetKey: string,
  excludeUserId?: string | null
) {
  const follows = await prisma.follow.findMany({
    where: {
      targetType,
      targetKey,
      ...(excludeUserId ? { userId: { not: excludeUserId } } : {})
    },
    select: {
      userId: true
    }
  });

  return Array.from(new Set(follows.map((follow) => follow.userId)));
}

export async function listFollowedTargets(userId: string): Promise<FollowedTargetView[]> {
  const follows = await prisma.follow.findMany({
    where: { userId },
    orderBy: {
      createdAt: "desc"
    }
  });

  const resolved = await Promise.all(
    follows.map(async (follow) => {
      const target = await resolveFollowTarget(follow.targetType, follow.targetKey, userId);

      if (!target) {
        return null;
      }

      return {
        id: follow.id,
        targetType: follow.targetType,
        targetKey: follow.targetKey,
        followedAt: follow.createdAt,
        ...target
      } satisfies FollowedTargetView;
    })
  );

  return resolved.flatMap((item) => (item ? [item] : []));
}
