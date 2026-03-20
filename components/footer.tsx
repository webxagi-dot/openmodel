import Link from "next/link";

export function Footer() {
  return (
    <footer className="site-footer">
      <div className="container footer-grid">
        <div>
          <h3>Open Model Hub</h3>
          <p>
            Catalog, audit, benchmark, and package open models, datasets, organizations,
            skills, collections, and community discussions with code, training data, and weights visible together.
          </p>
        </div>

        <div>
          <h4>Explore</h4>
          <div className="footer-links">
            <Link href="/models">Models</Link>
            <Link href="/datasets">Datasets</Link>
            <Link href="/skills">Skills</Link>
            <Link href="/organizations">Organizations</Link>
            <Link href="/collections">Collections</Link>
            <Link href="/discussions">Discussions</Link>
          </div>
        </div>

        <div>
          <h4>Trust</h4>
          <div className="footer-links">
            <Link href="/submit">Submission workflow</Link>
            <Link href="/dashboard">Reviewer dashboard</Link>
            <Link href="/api/catalog">Catalog API</Link>
            <Link href="/api/skills">Skills API</Link>
            <Link href="/api/organizations">Organizations API</Link>
            <Link href="/api/discussions">Discussions API</Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
