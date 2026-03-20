import "server-only";

import { FollowTargetType } from "@/generated/prisma/sqlite";

type PublicResourceType = "model" | "dataset" | "skill";

function unique(values: string[]) {
  return Array.from(new Set(values.filter(Boolean)));
}

function normalizeTagPart(value?: string | null) {
  const normalized = value?.trim().toLowerCase();

  if (!normalized) {
    return "all";
  }

  return normalized.replace(/[^a-z0-9_-]+/g, "-");
}

export function getCatalogStatsTag() {
  return "public:catalog:stats";
}

export function getCatalogSearchTag() {
  return "public:catalog:search";
}

export function getResourceListTag(resourceType: PublicResourceType) {
  return `public:${resourceType}:list`;
}

export function getResourceCountTag(resourceType: PublicResourceType) {
  return `public:${resourceType}:count`;
}

export function getResourceDetailTag(resourceType: PublicResourceType, slug: string) {
  return `public:${resourceType}:${normalizeTagPart(slug)}`;
}

export function getSkillPackageTag(slug: string) {
  return `public:skill:${normalizeTagPart(slug)}:package`;
}

export function getSkillManifestTag(slug: string) {
  return `public:skill:${normalizeTagPart(slug)}:manifest`;
}

export function getOrganizationDirectoryTag() {
  return "public:organizations:list";
}

export function getOrganizationCountTag() {
  return "public:organizations:count";
}

export function getOrganizationIdentityTag() {
  return "public:organizations:identity";
}

export function getOrganizationEntryTag(slug: string) {
  return `public:organization:${normalizeTagPart(slug)}`;
}

export function getOrganizationCatalogTag(slug: string) {
  return `public:organization:${normalizeTagPart(slug)}:catalog`;
}

export function getCollectionListTag() {
  return "public:collections:list";
}

export function getCollectionDetailTag(slug: string) {
  return `public:collection:${normalizeTagPart(slug)}`;
}

export function getDiscussionListTag() {
  return "public:discussions:list";
}

export function getDiscussionDetailTag(id: string) {
  return `public:discussion:${normalizeTagPart(id)}`;
}

export function getFollowSnapshotTag(targetType: FollowTargetType, targetKey: string) {
  return `public:follow:${targetType}:${normalizeTagPart(targetKey)}`;
}

export function getResourcePublicationTags(input: {
  resourceType: PublicResourceType;
  slug: string;
  organizationSlug: string;
}) {
  const tags = [
    getCatalogStatsTag(),
    getCatalogSearchTag(),
    getOrganizationDirectoryTag(),
    getOrganizationCountTag(),
    getOrganizationIdentityTag(),
    getOrganizationEntryTag(input.organizationSlug),
    getOrganizationCatalogTag(input.organizationSlug),
    getResourceListTag(input.resourceType),
    getResourceCountTag(input.resourceType),
    getResourceDetailTag(input.resourceType, input.slug)
  ];

  if (input.resourceType === "skill") {
    tags.push(getSkillPackageTag(input.slug), getSkillManifestTag(input.slug));
  }

  return unique(tags);
}

export function getCollectionSurfaceTags(slug: string) {
  return unique([
    getCollectionListTag(),
    getCollectionDetailTag(slug),
    getFollowSnapshotTag(FollowTargetType.collection, slug)
  ]);
}

export function getDiscussionSurfaceTags(id: string) {
  return unique([
    getDiscussionListTag(),
    getDiscussionDetailTag(id),
    getFollowSnapshotTag(FollowTargetType.discussion, id)
  ]);
}

export function getFollowSurfaceTags(targetType: FollowTargetType, targetKey: string) {
  return unique([getFollowSnapshotTag(targetType, targetKey)]);
}
