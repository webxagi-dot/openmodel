import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { SsoAccountPicker } from "@/components/sso-account-picker";
import { getCurrentUser, getDefaultRouteForUser } from "@/lib/auth";
import { getIdentityProviderBySlug, getIdentityProviderKindLabel } from "@/lib/sso";

export const dynamic = "force-dynamic";

export default async function SsoProviderLoginPage({ params }: { params: { slug: string } }) {
  const user = await getCurrentUser();

  if (user) {
    redirect(getDefaultRouteForUser(user));
  }

  const provider = await getIdentityProviderBySlug(params.slug);

  if (!provider || !provider.enabled) {
    notFound();
  }

  return (
    <div className="page-shell container section-block">
      <div className="section-header">
        <span className="eyebrow">{getIdentityProviderKindLabel(provider.kind)}</span>
        <h2>{provider.name}</h2>
        <p>{provider.summary || "Choose a linked account to continue through the local SSO preview flow."}</p>
      </div>

      <div className="feature-card banner-card">
        <div>
          <h3>Provider scope</h3>
          <p>{provider.organization?.name || "Global reviewer provider"}</p>
        </div>
        <Link href="/login" className="button button-secondary">
          Back to login
        </Link>
      </div>

      <SsoAccountPicker providerSlug={provider.slug} providerName={provider.name} accounts={provider.accounts} />
    </div>
  );
}
