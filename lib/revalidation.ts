import { CatalogResourceType, FollowTargetType } from "@/generated/prisma/sqlite";
import { revalidatePath, revalidateTag } from "next/cache";

import {
  getCollectionSurfaceTags,
  getDiscussionSurfaceTags,
  getFollowSurfaceTags,
  getResourcePublicationTags
} from "@/lib/cache-tags";
import { prisma } from "@/lib/prisma";

type ReleaseType = "model" | "dataset" | "skill";

type SubmissionPublicationTarget = {
  releaseType: ReleaseType;
  slug: string;
  organization: {
    slug: string;
  };
};

function getCatalogIndexPath(releaseType: ReleaseType) {
  switch (releaseType) {
    case "dataset":
      return "/datasets";
    case "skill":
      return "/skills";
    default:
      return "/models";
  }
}

function revalidateTags(tags: string[]) {
  for (const tag of new Set(tags)) {
    revalidateTag(tag);
  }
}

async function revalidateRelatedCommunitySurfaces(resourceType: CatalogResourceType, resourceSlug: string) {
  const [collections, discussions] = await Promise.all([
    prisma.collection.findMany({
      where: {
        isPublic: true,
        items: {
          some: {
            resourceType,
            resourceSlug
          }
        }
      },
      select: {
        slug: true
      }
    }),
    prisma.discussionThread.findMany({
      where: {
        resourceType,
        resourceSlug
      },
      select: {
        id: true
      }
    })
  ]);

  revalidatePath("/collections");
  revalidatePath("/discussions");

  for (const collection of collections) {
    revalidateCollectionPathsAndTags(collection.slug);
  }

  for (const discussion of discussions) {
    revalidateDiscussionPathsAndTags(discussion.id);
  }
}

export async function revalidateSubmissionPublicationPaths(target: SubmissionPublicationTarget) {
  const resourceIndexPath = getCatalogIndexPath(target.releaseType);

  revalidatePath("/");
  revalidatePath("/models");
  revalidatePath("/datasets");
  revalidatePath("/skills");
  revalidatePath("/organizations");
  revalidatePath(resourceIndexPath);
  revalidatePath(`${resourceIndexPath}/${target.slug}`);
  revalidatePath(`/organizations/${target.organization.slug}`);

  revalidateTags(
    getResourcePublicationTags({
      resourceType: target.releaseType,
      slug: target.slug,
      organizationSlug: target.organization.slug
    })
  );

  await revalidateRelatedCommunitySurfaces(target.releaseType as CatalogResourceType, target.slug);
}

export function revalidateReportPublicationPaths(submissionId: string) {
  revalidatePath("/");
  revalidatePath("/reports");
  revalidatePath(`/reports/${submissionId}`);
}

export function revalidateCollectionPathsAndTags(slug: string) {
  revalidatePath("/collections");
  revalidatePath(`/collections/${slug}`);
  revalidateTags(getCollectionSurfaceTags(slug));
}

export function revalidateDiscussionPathsAndTags(id: string) {
  revalidatePath("/discussions");
  revalidatePath(`/discussions/${id}`);
  revalidateTags(getDiscussionSurfaceTags(id));
}

export function revalidateFollowPathsAndTags(targetType: FollowTargetType, targetKey: string) {
  revalidateTags(getFollowSurfaceTags(targetType, targetKey));
}
