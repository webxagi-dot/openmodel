import Link from "next/link";

import { getAverageAuditScore } from "@/lib/data";
import { Model } from "@/lib/types";

interface ModelCardProps {
  model: Model;
}

export function ModelCard({ model }: ModelCardProps) {
  const opennessScore = getAverageAuditScore(model);
  const organizationHref = model.organizationSlug ? `/organizations/${model.organizationSlug}` : null;

  return (
    <article className="catalog-card">
      <div className="card-topline">
        <span className="pill pill-strong">{model.opennessTier}</span>
        <span className="muted">Updated {model.updatedAt}</span>
      </div>

      <div className="card-heading">
        <div>
          <h3>{model.name}</h3>
          <p>
            {organizationHref ? (
              <Link href={organizationHref} className="muted">
                {model.organization}
              </Link>
            ) : (
              model.organization
            )}
          </p>
        </div>
        <div className="score-chip">
          <strong>{opennessScore}</strong>
          <span>Open score</span>
        </div>
      </div>

      <p className="card-summary">{model.summary}</p>

      <div className="chip-row">
        {model.modalities.map((item) => (
          <span key={item} className="pill">
            {item}
          </span>
        ))}
        {model.tasks.map((item) => (
          <span key={item} className="pill pill-subtle">
            {item}
          </span>
        ))}
      </div>

      <div className="stat-row">
        <div>
          <span>Parameters</span>
          <strong>{model.params}</strong>
        </div>
        <div>
          <span>Context</span>
          <strong>{model.contextWindow}</strong>
        </div>
        <div>
          <span>License</span>
          <strong>{model.license}</strong>
        </div>
      </div>

      <div className="card-actions">
        <Link href={`/models/${model.slug}`} className="button button-primary">
          View model
        </Link>
        <Link href={`/models/${model.slug}#deploy`} className="button button-secondary">
          Deploy guide
        </Link>
        <span className="muted">{model.downloads} monthly pulls</span>
      </div>
    </article>
  );
}
