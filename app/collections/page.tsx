import Link from "next/link";
import { redirect } from "next/navigation";

import { CollectionCard } from "@/components/collection-card";
import { SectionHeader } from "@/components/section-header";
import { getCurrentUser } from "@/lib/auth";
import {
  countCollections,
  getCatalogResourceLabel,
  listCollections,
  listPublicCollectionsPage,
  parseCatalogResourceType,
  parsePublicCollectionSort,
  resolveCommunityResource,
  serializeCollectionsForPublicView
} from "@/lib/community";
import { createPageInfo, normalizeLimit, normalizePage } from "@/lib/pagination";

export const dynamic = "force-dynamic";

function buildCollectionsHref(
  searchParams: { type?: string; slug?: string; mine?: string; sort?: string; page?: string },
  updates: Record<string, string | null>
) {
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
  return query ? `/collections?${query}` : "/collections";
}

export default async function CollectionsPage({
  searchParams
}: {
  searchParams?: { type?: string; slug?: string; mine?: string; sort?: string; page?: string; per_page?: string };
}) {
  const user = await getCurrentUser();
  const mine = searchParams?.mine === "true";

  if (mine && !user) {
    redirect("/login");
  }

  const resourceType = parseCatalogResourceType(searchParams?.type);
  const resourceSlug = searchParams?.slug ?? null;
  const resource = resourceType && resourceSlug ? await resolveCommunityResource(resourceType, resourceSlug) : null;
  const resourceLabel = resourceType ? getCatalogResourceLabel(resourceType).toLowerCase() : null;
  const page = normalizePage(searchParams?.page);
  const perPage = normalizeLimit(searchParams?.per_page, 12, 24);
  const sort = parsePublicCollectionSort(searchParams?.sort);

  const pageState = mine
    ? await (async () => {
        const totalCount = await countCollections({
          resourceType,
          resourceSlug,
          featuredOnly: false,
          ownerId: user?.id,
          includePrivate: true
        });
        const pageInfo = createPageInfo({ page, perPage, totalCount });
        const collections = await serializeCollectionsForPublicView(
          await listCollections({
            resourceType,
            resourceSlug,
            featuredOnly: false,
            ownerId: user?.id,
            includePrivate: true,
            page: pageInfo.page,
            limit: pageInfo.perPage,
            sort: "recent"
          })
        );

        return {
          collections,
          pageInfo,
          sort: "recent" as const
        };
      })()
    : await listPublicCollectionsPage({
        resourceType,
        resourceSlug,
        featuredOnly: false,
        page,
        limit: perPage,
        sort
      });

  return (
    <div className="page-shell container section-block">
      <SectionHeader
        eyebrow="Collections"
        title={mine ? "Your curated open stacks" : "Curated stacks from reviewers, operators, and community maintainers"}
        description={
          mine
            ? "Create reusable stacks for your team, keep drafts private when needed, and publish the strongest combinations to the community."
            : "Collections package together models, datasets, skills, and organizations so teams can share repeatable open AI stacks instead of isolated links."
        }
      />

      <div className="card-actions">
        {user ? (
          <>
            <Link href={mine ? "/collections/new" : "/collections?mine=true"} className="button button-primary">
              {mine ? "Create collection" : "View my collections"}
            </Link>
            {mine ? (
              <Link href="/collections" className="button button-secondary">
                Browse public collections
              </Link>
            ) : null}
          </>
        ) : (
          <Link href="/login" className="button button-primary">
            Sign in to curate
          </Link>
        )}
      </div>

      {!mine ? (
        <div className="card-actions">
          <Link
            href={buildCollectionsHref(searchParams ?? {}, { sort: "featured", page: null })}
            className={`button button-secondary button-small ${pageState.sort === "featured" ? "button-primary" : ""}`}
          >
            Featured first
          </Link>
          <Link
            href={buildCollectionsHref(searchParams ?? {}, { sort: "recent", page: null })}
            className={`button button-secondary button-small ${pageState.sort === "recent" ? "button-primary" : ""}`}
          >
            Recently updated
          </Link>
        </div>
      ) : null}

      {resource && resourceLabel ? (
        <div className="notice notice-info">
          Showing collections that include this {resourceLabel}: <strong>{resource.name}</strong>
        </div>
      ) : null}

      {pageState.collections.length ? (
        <>
          <div className="catalog-grid">
            {pageState.collections.map((collection) => (
              <CollectionCard key={collection.id} collection={collection} />
            ))}
          </div>

          <div className="card-actions">
            <span className="muted">
              Page {pageState.pageInfo.page} of {Math.max(pageState.pageInfo.totalPages, 1)} · {pageState.pageInfo.totalCount} collections
            </span>
            <div className="chip-row">
              <Link
                href={buildCollectionsHref(searchParams ?? {}, { page: pageState.pageInfo.previousPage ? String(pageState.pageInfo.previousPage) : null })}
                className={`button button-secondary button-small ${pageState.pageInfo.hasPreviousPage ? "" : "button-disabled"}`}
              >
                Previous
              </Link>
              <Link
                href={buildCollectionsHref(searchParams ?? {}, { page: pageState.pageInfo.nextPage ? String(pageState.pageInfo.nextPage) : null })}
                className={`button button-secondary button-small ${pageState.pageInfo.hasNextPage ? "" : "button-disabled"}`}
              >
                Next
              </Link>
            </div>
          </div>
        </>
      ) : (
        <div className="detail-section">
          <h2>{mine ? "No collections yet" : "No public collections matched"}</h2>
          <p>
            {mine
              ? "Start with one model, dataset, or skill and turn it into a reusable stack for your team or the wider community."
              : "Try another filter, or sign in and publish the first collection for this slice of the catalog."}
          </p>
        </div>
      )}
    </div>
  );
}
