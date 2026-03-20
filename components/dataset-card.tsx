import Link from "next/link";

import { Dataset } from "@/lib/types";

interface DatasetCardProps {
  dataset: Dataset;
}

export function DatasetCard({ dataset }: DatasetCardProps) {
  const organizationHref = dataset.organizationSlug ? `/organizations/${dataset.organizationSlug}` : null;

  return (
    <article className="catalog-card">
      <div className="card-topline">
        <span className="pill pill-strong">Dataset</span>
        <span className="muted">Updated {dataset.updatedAt}</span>
      </div>

      <div className="card-heading">
        <div>
          <h3>{dataset.name}</h3>
          <p>
            {organizationHref ? (
              <Link href={organizationHref} className="muted">
                {dataset.organization}
              </Link>
            ) : (
              dataset.organization
            )}
          </p>
        </div>
        <div className="score-chip">
          <strong>{dataset.documentationScore}</strong>
          <span>Docs score</span>
        </div>
      </div>

      <p className="card-summary">{dataset.summary}</p>

      <div className="chip-row">
        {dataset.modalities.map((item) => (
          <span key={item} className="pill">
            {item}
          </span>
        ))}
        {dataset.domains.map((item) => (
          <span key={item} className="pill pill-subtle">
            {item}
          </span>
        ))}
      </div>

      <div className="stat-row">
        <div>
          <span>Scale</span>
          <strong>{dataset.size}</strong>
        </div>
        <div>
          <span>License</span>
          <strong>{dataset.license}</strong>
        </div>
        <div>
          <span>Provenance</span>
          <strong>Traceable</strong>
        </div>
      </div>

      <div className="card-actions">
        <Link href={`/datasets/${dataset.slug}`} className="button button-primary">
          View dataset
        </Link>
        <span className="muted">{dataset.provenance}</span>
      </div>
    </article>
  );
}
