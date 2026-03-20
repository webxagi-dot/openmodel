import type { MetadataRoute } from "next";

import { listPublicCollections, listPublicDiscussionThreads } from "@/lib/community";
import { listPublishedDatasets } from "@/lib/dataset-resources";
import { listPublishedModels } from "@/lib/model-resources";
import { listPublishedSkills } from "@/lib/skill-resources";
import { listPublishedOrganizationRouteEntries } from "@/lib/organization-resources";
import { listPublishedReports } from "@/lib/reports";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = "https://open-model-hub.local";

  const staticRoutes = [
    "",
    "/models",
    "/datasets",
    "/skills",
    "/organizations",
    "/collections",
    "/discussions",
    "/benchmarks",
    "/reports",
    "/submit"
  ].map((path) => ({
    url: `${baseUrl}${path}`,
    lastModified: new Date("2026-03-09")
  }));

  const [publishedModels, publishedDatasets, publishedSkills] = await Promise.all([
    listPublishedModels(),
    listPublishedDatasets(),
    listPublishedSkills()
  ]);

  const modelRoutes = publishedModels.map((model) => ({
    url: `${baseUrl}/models/${model.slug}`,
    lastModified: new Date(model.updatedAt)
  }));

  const datasetRoutes = publishedDatasets.map((dataset) => ({
    url: `${baseUrl}/datasets/${dataset.slug}`,
    lastModified: new Date(dataset.updatedAt)
  }));

  const skillRoutes = publishedSkills.map((skill) => ({
    url: `${baseUrl}/skills/${skill.slug}`,
    lastModified: new Date(skill.updatedAt)
  }));

  const organizations = await listPublishedOrganizationRouteEntries();
  const organizationRoutes = organizations.map((organization) => ({
    url: `${baseUrl}/organizations/${organization.slug}`,
    lastModified: organization.updatedAt
  }));

  const collections = await listPublicCollections();
  const collectionRoutes = collections.map((collection) => ({
    url: `${baseUrl}/collections/${collection.slug}`,
    lastModified: new Date(collection.updatedAt)
  }));

  const discussions = await listPublicDiscussionThreads();
  const discussionRoutes = discussions.map((thread) => ({
    url: `${baseUrl}/discussions/${thread.id}`,
    lastModified: new Date(thread.updatedAt)
  }));

  const reports = await listPublishedReports();
  const reportRoutes = reports.map((report) => ({
    url: `${baseUrl}/reports/${report.id}`,
    lastModified: new Date(report.updatedAt)
  }));

  return [
    ...staticRoutes,
    ...modelRoutes,
    ...datasetRoutes,
    ...skillRoutes,
    ...organizationRoutes,
    ...collectionRoutes,
    ...discussionRoutes,
    ...reportRoutes
  ];
}
