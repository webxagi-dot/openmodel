import Link from "next/link";
import { notFound } from "next/navigation";

import { IdentityProviderConfigForm } from "@/components/identity-provider-config-form";
import { requireReviewer } from "@/lib/auth";
import { getIdentityProviderBySlug, getIdentityProviderKindLabel } from "@/lib/sso";
import { formatSubmissionDate } from "@/lib/submissions";

export const dynamic = "force-dynamic";

export default async function IdentityProviderDetailPage({ params }: { params: { slug: string } }) {
  await requireReviewer();
  const provider = await getIdentityProviderBySlug(params.slug);

  if (!provider) {
    notFound();
  }

  const lastLoginAt = provider.accounts
    .map((account) => account.lastLoginAt)
    .filter((value): value is Date => Boolean(value))
    .sort((left, right) => right.getTime() - left.getTime())[0];

  return (
    <div className="page-shell container section-block">
      <div className="section-header">
        <span className="eyebrow">Identity provider</span>
        <h2>{provider.name}</h2>
        <p>{provider.summary || "Adjust staged SSO configuration, keep linked accounts visible, and verify provider health before enabling the login path."}</p>
      </div>

      <article className="feature-card banner-card">
        <div>
          <h3>{getIdentityProviderKindLabel(provider.kind)} routing</h3>
          <p>{provider.organization?.name || "Global reviewer access"}</p>
        </div>
        <Link href="/identity" className="button button-secondary">
          Back to identity inventory
        </Link>
      </article>

      <div className="list-grid">
        <div className="list-card">
          <strong>Status</strong>
          <span className={`status status-${provider.enabled ? "success" : "archived"}`}>{provider.enabled ? "Enabled" : "Disabled"}</span>
        </div>
        <div className="list-card">
          <strong>Linked accounts</strong>
          <span>{provider.accounts.length}</span>
        </div>
        <div className="list-card">
          <strong>Latest login</strong>
          <span>{lastLoginAt ? formatSubmissionDate(lastLoginAt) : "Never"}</span>
        </div>
      </div>

      <IdentityProviderConfigForm
        provider={{
          slug: provider.slug,
          name: provider.name,
          kindLabel: getIdentityProviderKindLabel(provider.kind),
          organizationName: provider.organization?.name || "Global",
          summary: provider.summary || "",
          buttonLabel: provider.buttonLabel || "",
          clientId: provider.clientId || "",
          scopes: provider.scopes || "",
          discoveryUrl: provider.discoveryUrl || "",
          authorizationUrl: provider.authorizationUrl || "",
          tokenUrl: provider.tokenUrl || "",
          userInfoUrl: provider.userInfoUrl || "",
          enabled: provider.enabled
        }}
      />

      <article className="detail-section stack">
        <h2>Linked provider accounts</h2>
        <div className="table-shell">
          <table className="benchmark-table">
            <thead>
              <tr>
                <th>Provider account</th>
                <th>Email</th>
                <th>Mapped user</th>
                <th>Workspace</th>
                <th>Last login</th>
              </tr>
            </thead>
            <tbody>
              {provider.accounts.length ? (
                provider.accounts.map((account) => (
                  <tr key={account.id}>
                    <td>{account.displayName}</td>
                    <td>{account.email}</td>
                    <td>{account.user.name}</td>
                    <td>{account.user.organization?.name || "Reviewer"}</td>
                    <td>{account.lastLoginAt ? formatSubmissionDate(account.lastLoginAt) : "Never"}</td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={5}>No linked accounts.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </article>
    </div>
  );
}
