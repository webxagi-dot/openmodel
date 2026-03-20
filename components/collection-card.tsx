import Link from "next/link";

import { PublicCollectionRecord, getCatalogResourceLabel } from "@/lib/community";
import { formatSubmissionDate } from "@/lib/submissions";

type CollectionCardProps = {
  collection: PublicCollectionRecord;
};

export function CollectionCard({ collection }: CollectionCardProps) {
  return (
    <article className="catalog-card">
      <div className="card-topline">
        <span className="pill pill-strong">{collection.isFeatured ? "Featured collection" : "Collection"}</span>
        <span className="muted">Updated {formatSubmissionDate(collection.updatedAt)}</span>
      </div>

      <div className="card-heading">
        <div>
          <h3>{collection.title}</h3>
          <p>
            Curated by {collection.owner.name} · {collection.owner.title}
          </p>
        </div>
        <div className="score-chip">
          <strong>{collection.items.length}</strong>
          <span>Items</span>
        </div>
      </div>

      <p className="card-summary">{collection.summary}</p>

      <div className="stack small-gap">
        {collection.previewItems.map((item) => (
          <Link key={`${item.type}-${item.slug}`} href={item.href} className="list-card linked-card">
            <strong>{item.name}</strong>
            <span>
              {getCatalogResourceLabel(item.type)} · {item.summary}
            </span>
          </Link>
        ))}
      </div>

      <div className="card-actions">
        <Link href={`/collections/${collection.slug}`} className="button button-primary">
          View collection
        </Link>
        <span className="muted">Portable community curation for open resources</span>
      </div>
    </article>
  );
}
