import Link from "next/link";

import { OrganizationDirectoryEntry } from "@/lib/types";

type OrganizationCardProps = {
  organization: OrganizationDirectoryEntry;
};

export function OrganizationCard({ organization }: OrganizationCardProps) {
  return (
    <article className="catalog-card">
      <div className="card-topline">
        <span className="pill pill-strong">Organization</span>
        <span className="muted">Founded {organization.founded}</span>
      </div>

      <div className="card-heading">
        <div>
          <h3>{organization.name}</h3>
          <p>{organization.focus}</p>
        </div>
        <div className="score-chip">
          <strong>{organization.ecosystemScore}</strong>
          <span>Ecosystem score</span>
        </div>
      </div>

      <p className="card-summary">{organization.summary}</p>

      <div className="chip-row">
        {organization.regions.map((region) => (
          <span key={region} className="pill pill-subtle">
            {region}
          </span>
        ))}
      </div>

      <div className="stat-row">
        <div>
          <span>Models</span>
          <strong>{organization.modelCount}</strong>
        </div>
        <div>
          <span>Datasets</span>
          <strong>{organization.datasetCount}</strong>
        </div>
        <div>
          <span>Skills</span>
          <strong>{organization.skillCount}</strong>
        </div>
        <div>
          <span>Maintainers</span>
          <strong>{organization.maintainers}</strong>
        </div>
      </div>

      <div className="card-actions">
        <Link href={`/organizations/${organization.slug}`} className="button button-primary">
          View organization
        </Link>
        <span className="muted">{organization.community}</span>
      </div>
    </article>
  );
}
