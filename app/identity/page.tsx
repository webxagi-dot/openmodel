import Link from "next/link";

import { requireReviewer } from "@/lib/auth";
import { getIdentityProviderKindLabel, listIdentityProvidersWithAccounts } from "@/lib/sso";
import { formatSubmissionDate } from "@/lib/submissions";

export const dynamic = "force-dynamic";

export default async function IdentityPage() {
  await requireReviewer();
  const providers = await listIdentityProvidersWithAccounts();

  return (
    <div className="page-shell container section-block">
      <div className="section-header">
        <span className="eyebrow">Identity</span>
        <h2>Provider inventory and linked accounts</h2>
        <p>Use this surface to audit staged SSO providers, review linked local accounts, and tune provider config without leaving the operator console.</p>
      </div>

      <div className="stack small-gap">
        {providers.map((provider) => (
          <article key={provider.id} className="detail-section stack">
            <div className="card-actions">
              <div>
                <h2>{provider.name}</h2>
                <p>{provider.summary || "Provider is staged for local OAuth / SSO preview flows."}</p>
              </div>
              <div className="card-actions">
                <span className={`status status-${provider.enabled ? "success" : "archived"}`}>
                  {provider.enabled ? "enabled" : "disabled"}
                </span>
                <span className="pill pill-subtle">{getIdentityProviderKindLabel(provider.kind)}</span>
                <Link href={`/identity/providers/${provider.slug}`} className="button button-secondary button-small">
                  Manage config
                </Link>
              </div>
            </div>
            <div className="list-grid">
              <div className="list-card">
                <strong>Organization</strong>
                <span>{provider.organization?.name || "Global"}</span>
              </div>
              <div className="list-card">
                <strong>Client ID</strong>
                <span>{provider.clientId || "Configured outside this demo"}</span>
              </div>
              <div className="list-card">
                <strong>Scopes</strong>
                <span>{provider.scopes || "openid profile email"}</span>
              </div>
            </div>
            <div className="table-shell">
              <table className="benchmark-table">
                <thead>
                  <tr>
                    <th>Provider account</th>
                    <th>Email</th>
                    <th>Mapped user</th>
                    <th>Last login</th>
                  </tr>
                </thead>
                <tbody>
                  {provider.accounts.map((account) => (
                    <tr key={account.id}>
                      <td>{account.displayName}</td>
                      <td>{account.email}</td>
                      <td>{account.user.name}</td>
                      <td>{account.lastLoginAt ? formatSubmissionDate(account.lastLoginAt) : "Never"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
