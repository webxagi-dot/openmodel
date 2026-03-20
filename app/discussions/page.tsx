import Link from "next/link";

import { DiscussionCard } from "@/components/discussion-card";
import { DiscussionThreadForm } from "@/components/discussion-thread-form";
import { SectionHeader } from "@/components/section-header";
import { getCurrentUser } from "@/lib/auth";
import {
  getCatalogResourceLabel,
  listPublicDiscussionThreadsPage,
  parseCatalogResourceType,
  parsePublicDiscussionSort,
  resolveCommunityResource
} from "@/lib/community";
import { normalizeLimit, normalizePage } from "@/lib/pagination";

export const dynamic = "force-dynamic";

function buildDiscussionsHref(searchParams: { type?: string; slug?: string; sort?: string; page?: string }, updates: Record<string, string | null>) {
  const params = new URLSearchParams();

  for (const [key, value] of Object.entries(searchParams)) {
    if (value) {
      params.set(key, value);
    }
  }

  for (const [key, value] of Object.entries(updates)) {
    if (value) {
      params.set(key, value);
    } else {
      params.delete(key);
    }
  }

  const query = params.toString();
  return query ? `/discussions?${query}` : "/discussions";
}

export default async function DiscussionsPage({
  searchParams
}: {
  searchParams?: { type?: string; slug?: string; sort?: string; page?: string; per_page?: string };
}) {
  const resourceType = parseCatalogResourceType(searchParams?.type);
  const resourceSlug = searchParams?.slug ?? null;
  const resource = resourceType && resourceSlug ? await resolveCommunityResource(resourceType, resourceSlug) : null;
  const resourceLabel = resourceType ? getCatalogResourceLabel(resourceType).toLowerCase() : null;
  const user = await getCurrentUser();
  const sort = parsePublicDiscussionSort(searchParams?.sort);
  const page = normalizePage(searchParams?.page);
  const perPage = normalizeLimit(searchParams?.per_page, 12, 24);
  const result = await listPublicDiscussionThreadsPage({
    resourceType,
    resourceSlug,
    sort,
    page,
    limit: perPage
  });

  return (
    <div className="page-shell container section-block">
      <SectionHeader
        eyebrow="Discussions"
        title="Developer and reviewer conversations around open AI releases"
        description="Use public threads to compare evidence standards, debate evaluation methodology, and share operational experience across the open ecosystem."
      />

      <div className="card-actions">
        <Link
          href={buildDiscussionsHref(searchParams ?? {}, { sort: "activity", page: null })}
          className={`button button-secondary button-small ${sort === "activity" ? "button-primary" : ""}`}
        >
          Active now
        </Link>
        <Link
          href={buildDiscussionsHref(searchParams ?? {}, { sort: "replies", page: null })}
          className={`button button-secondary button-small ${sort === "replies" ? "button-primary" : ""}`}
        >
          Most replied
        </Link>
      </div>

      {resource && resourceLabel ? (
        <div className="notice notice-info">
          Showing discussions for this {resourceLabel}: <strong>{resource.name}</strong>
        </div>
      ) : null}

      <DiscussionThreadForm
        canPost={Boolean(user)}
        initialResourceType={resourceType}
        initialResourceSlug={resourceSlug}
      />

      <div className="catalog-grid">
        {result.threads.map((thread) => (
          <DiscussionCard key={thread.id} thread={thread} />
        ))}
      </div>

      <div className="card-actions">
        <span className="muted">
          Page {result.pageInfo.page} of {Math.max(result.pageInfo.totalPages, 1)} · {result.pageInfo.totalCount} discussions
        </span>
        <div className="chip-row">
          <Link
            href={buildDiscussionsHref(searchParams ?? {}, { page: result.pageInfo.previousPage ? String(result.pageInfo.previousPage) : null })}
            className={`button button-secondary button-small ${result.pageInfo.hasPreviousPage ? "" : "button-disabled"}`}
          >
            Previous
          </Link>
          <Link
            href={buildDiscussionsHref(searchParams ?? {}, { page: result.pageInfo.nextPage ? String(result.pageInfo.nextPage) : null })}
            className={`button button-secondary button-small ${result.pageInfo.hasNextPage ? "" : "button-disabled"}`}
          >
            Next
          </Link>
        </div>
      </div>
    </div>
  );
}
