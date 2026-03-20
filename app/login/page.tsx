import { redirect } from "next/navigation";

import { LoginForm } from "@/components/login-form";
import { SsoProviderList } from "@/components/sso-provider-list";
import { getCurrentUser, getDefaultRouteForUser, listDemoCredentials } from "@/lib/auth";
import { listEnabledIdentityProviders } from "@/lib/sso";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  const user = await getCurrentUser();

  if (user) {
    redirect(getDefaultRouteForUser(user));
  }

  const [demos, providers] = await Promise.all([
    listDemoCredentials(),
    listEnabledIdentityProviders()
  ]);

  return (
    <div className="page-shell container section-block">
      <div className="section-header">
        <span className="eyebrow">Identity and access</span>
        <h2>Sign in with local credentials or staged SSO</h2>
        <p>
          Authentication now supports database sessions, role-based access, linked identity providers,
          and a local SSO preview flow for enterprise sign-in.
        </p>
      </div>
      <div className="catalog-grid login-grid">
        <LoginForm demos={demos} />
        <SsoProviderList providers={providers} />
      </div>
    </div>
  );
}
