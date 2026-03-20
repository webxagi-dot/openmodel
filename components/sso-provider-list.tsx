import Link from "next/link";

import { getIdentityProviderKindLabel, IdentityProviderRecord } from "@/lib/sso";

type SsoProviderListProps = {
  providers: IdentityProviderRecord[];
};

export function SsoProviderList({ providers }: SsoProviderListProps) {
  return (
    <div className="stack">
      <div className="section-header compact-section-header">
        <span className="eyebrow">SSO / OAuth</span>
        <h2>Continue with an identity provider</h2>
        <p>Local demo mode includes staged provider configs and linked enterprise accounts.</p>
      </div>

      <div className="catalog-grid login-grid">
        {providers.map((provider) => (
          <article key={provider.id} className="catalog-card">
            <div className="card-topline">
              <span className="pill pill-subtle">{getIdentityProviderKindLabel(provider.kind)}</span>
              {provider.organization ? <span className="muted">{provider.organization.name}</span> : null}
            </div>
            <div className="card-heading">
              <div>
                <h3>{provider.name}</h3>
                <p>{provider.summary || "Provider is configured for staged local sign-in flows."}</p>
              </div>
            </div>
            <div className="card-actions">
              <Link href={`/login/sso/${provider.slug}`} className="button button-secondary">
                {provider.buttonLabel || `Continue with ${provider.name}`}
              </Link>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
