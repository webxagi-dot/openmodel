import Link from "next/link";
import { notFound } from "next/navigation";

import { CollectionFeatureToggle } from "@/components/collection-feature-toggle";
import { FollowToggleButton } from "@/components/follow-toggle-button";
import { getCurrentUser } from "@/lib/auth";
import {
  getCatalogResourceLabel,
  getOwnedCollectionBySlug,
  getPublicCollectionBySlug,
  serializeCollectionForPublicView
} from "@/lib/community";
import { formatSubmissionDate } from "@/lib/submissions";

export const dynamic = "force-dynamic";

export default async function CollectionDetailPage({ params }: { params: { slug: string } }) {
  const user = await getCurrentUser();
  const [publicCollection, ownedCollection] = await Promise.all([
    getPublicCollectionBySlug(params.slug),
    user ? getOwnedCollectionBySlug(params.slug, user.id) : null
  ]);

  const collection = publicCollection ?? (ownedCollection ? await serializeCollectionForPublicView(ownedCollection) : null);

  if (!collection) {
    notFound();
  }

  const canEdit = Boolean(ownedCollection && user?.id === ownedCollection.ownerId);
  const canManageCollection = user?.role === "reviewer";
  const items = collection.items.flatMap((item) => (item.resource ? [{ item, resource: item.resource }] : []));

  return (
    <div className="page-shell container detail-page">
      <section className="detail-hero">
        <div>
          <span className="eyebrow">{collection.isFeatured ? "Featured collection" : "Collection"}</span>
          <h1>{collection.title}</h1>
          <p>{collection.description || collection.summary}</p>
          <div className="chip-row">
            {canEdit ? (
              <Link href={`/collections/${collection.slug}/edit`} className="button button-secondary">
                Edit collection
              </Link>
            ) : null}
            <FollowToggleButton
              targetType="collection"
              targetKey={collection.slug}
              inactiveLabel="Follow collection"
              activeLabel="Following"
              metricSingularLabel="follower"
              metricPluralLabel="followers"
              small
            />
            {canManageCollection ? (
              <CollectionFeatureToggle slug={collection.slug} initialFeatured={collection.isFeatured} />
            ) : null}
          </div>
        </div>

        <aside className="detail-sidebar">
          <div className="score-panel">
            <span>Curated by</span>
            <strong>{collection.owner.name}</strong>
            <small>{collection.owner.title}</small>
          </div>
          <div className="stat-row compact">
            <div>
              <span>Items</span>
              <strong>{collection.items.length}</strong>
            </div>
            <div>
              <span>Updated</span>
              <strong>{formatSubmissionDate(collection.updatedAt)}</strong>
            </div>
            <div>
              <span>Featured</span>
              <strong>{collection.isFeatured ? "Yes" : "No"}</strong>
            </div>
            <div>
              <span>Visibility</span>
              <strong>{collection.isPublic ? "Public" : "Private"}</strong>
            </div>
          </div>
        </aside>
      </section>

      <section className="detail-layout">
        <div className="detail-main stack">
          <article className="detail-section">
            <h2>Collection summary</h2>
            <p>{collection.summary}</p>
          </article>

          <article className="detail-section">
            <h2>Included resources</h2>
            <div className="stack small-gap">
              {items.map(({ item, resource }) => (
                <Link key={item.id} href={resource.href} className="list-card linked-card">
                  <strong>{resource.name}</strong>
                  <span>
                    {getCatalogResourceLabel(item.resourceType)} · {resource.summary}
                  </span>
                  {item.note ? <span>{item.note}</span> : null}
                </Link>
              ))}
            </div>
          </article>
        </div>

        <aside className="detail-aside stack">
          <article className="detail-section">
            <h2>Curator</h2>
            <div className="stack small-gap">
              <div className="list-card">
                <strong>{collection.owner.name}</strong>
                <span>{collection.owner.title}</span>
              </div>
            </div>
          </article>

          <article className="detail-section">
            <h2>Community actions</h2>
            <div className="stack small-gap">
              <Link href="/discussions" className="list-card linked-card">
                <strong>Start a related discussion</strong>
                <span>Open a thread to debate criteria, substitutions, or package updates.</span>
              </Link>
              <Link href={`/api/collections/${collection.slug}`} className="list-card linked-card">
                <strong>Collection API payload</strong>
                <span>Read the collection as JSON for downstream tooling.</span>
              </Link>
            </div>
          </article>
        </aside>
      </section>
    </div>
  );
}
