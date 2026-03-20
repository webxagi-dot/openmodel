import Link from "next/link";

export default function AccessDeniedPage() {
  return (
    <div className="page-shell container section-block">
      <article className="detail-section narrow-layout">
        <span className="eyebrow">Access denied</span>
        <h1>You do not have permission to view this page.</h1>
        <p>
          This area is restricted by role or organization membership. Sign in with a
          reviewer or the correct organization admin persona.
        </p>
        <div className="hero-actions">
          <Link href="/login" className="button button-primary">
            Go to login
          </Link>
          <Link href="/" className="button button-secondary">
            Back home
          </Link>
        </div>
      </article>
    </div>
  );
}
