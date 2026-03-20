import Link from "next/link";

export default function NotFound() {
  return (
    <div className="page-shell container section-block">
      <article className="detail-section narrow-layout">
        <span className="eyebrow">404</span>
        <h1>Release not found</h1>
        <p>
          The model or dataset page you requested does not exist in the current catalog.
        </p>
        <div className="hero-actions">
          <Link href="/models" className="button button-primary">
            Browse models
          </Link>
          <Link href="/datasets" className="button button-secondary">
            Browse datasets
          </Link>
        </div>
      </article>
    </div>
  );
}
