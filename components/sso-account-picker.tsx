"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

type ProviderAccount = {
  id: string;
  providerAccountId: string;
  email: string;
  displayName: string;
  user: {
    name: string;
    title: string;
    role: string;
    organization?: {
      name: string;
      slug: string;
    } | null;
  };
};

type SsoAccountPickerProps = {
  providerSlug: string;
  providerName: string;
  accounts: ProviderAccount[];
};

export function SsoAccountPicker({ providerSlug, providerName, accounts }: SsoAccountPickerProps) {
  const router = useRouter();
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function signIn(providerAccountId: string) {
    setPendingId(providerAccountId);
    setError(null);

    try {
      const response = await fetch(`/api/sso/providers/${providerSlug}/session`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ providerAccountId })
      });
      const payload = (await response.json()) as { error?: string; redirectTo?: string };

      if (!response.ok || !payload.redirectTo) {
        throw new Error(payload.error || `Unable to sign in with ${providerName}`);
      }

      router.push(payload.redirectTo);
      router.refresh();
    } catch (ssoError) {
      setError(ssoError instanceof Error ? ssoError.message : `Unable to sign in with ${providerName}`);
    } finally {
      setPendingId(null);
    }
  }

  return (
    <div className="stack">
      {error ? <div className="notice notice-error">{error}</div> : null}
      <div className="catalog-grid login-grid">
        {accounts.map((account) => (
          <article key={account.id} className="catalog-card">
            <div className="card-topline">
              <span className="pill pill-strong">{account.user.role.replaceAll("_", " ")}</span>
              <span className="muted">{account.user.title}</span>
            </div>
            <div className="card-heading">
              <div>
                <h3>{account.displayName}</h3>
                <p>{account.email}</p>
              </div>
            </div>
            <p className="card-summary">
              Local user: <code>{account.user.name}</code>
              {account.user.organization ? ` · ${account.user.organization.name}` : ""}
            </p>
            <div className="card-actions">
              <button
                type="button"
                className="button button-primary"
                onClick={() => signIn(account.providerAccountId)}
                disabled={pendingId === account.providerAccountId}
              >
                {pendingId === account.providerAccountId ? "Signing in..." : `Continue with ${providerName}`}
              </button>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
