import Link from "next/link";

type AuditExportLinksProps = {
  hrefBase: string;
  title?: string;
  description?: string;
};

export function AuditExportLinks({
  hrefBase,
  title = "Audit export",
  description = "Download portable snapshots, a tar bundle, and a manifest with file checksums for compliance, community review, or archival."
}: AuditExportLinksProps) {
  return (
    <article className="detail-section stack small-gap">
      <h2>{title}</h2>
      <p>{description}</p>
      <div className="card-actions">
        <Link href={`${hrefBase}?format=json`} className="button button-secondary button-small">
          Export JSON
        </Link>
        <Link href={`${hrefBase}?format=markdown`} className="button button-secondary button-small">
          Export Markdown
        </Link>
        <Link href={`${hrefBase}?format=bundle`} className="button button-secondary button-small">
          Export Bundle
        </Link>
        <Link href={`${hrefBase}?format=manifest`} className="button button-secondary button-small">
          Export Manifest
        </Link>
      </div>
    </article>
  );
}
