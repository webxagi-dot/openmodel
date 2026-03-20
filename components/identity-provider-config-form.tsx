"use client";

import { useRouter } from "next/navigation";
import { FormEvent, useMemo, useState } from "react";

type IdentityProviderConfigFormProps = {
  provider: {
    slug: string;
    name: string;
    kindLabel: string;
    organizationName: string;
    summary: string;
    buttonLabel: string;
    clientId: string;
    scopes: string;
    discoveryUrl: string;
    authorizationUrl: string;
    tokenUrl: string;
    userInfoUrl: string;
    enabled: boolean;
  };
};

export function IdentityProviderConfigForm({ provider }: IdentityProviderConfigFormProps) {
  const router = useRouter();
  const initialState = useMemo(
    () => ({
      name: provider.name,
      summary: provider.summary,
      buttonLabel: provider.buttonLabel,
      clientId: provider.clientId,
      scopes: provider.scopes,
      discoveryUrl: provider.discoveryUrl,
      authorizationUrl: provider.authorizationUrl,
      tokenUrl: provider.tokenUrl,
      userInfoUrl: provider.userInfoUrl,
      enabled: provider.enabled
    }),
    [provider]
  );
  const [form, setForm] = useState(initialState);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  function updateField<Key extends keyof typeof form>(key: Key, value: (typeof form)[Key]) {
    setForm((current) => ({
      ...current,
      [key]: value
    }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setMessage(null);
    setError(null);

    try {
      const response = await fetch(`/api/identity/providers/${provider.slug}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify(form)
      });
      const payload = (await response.json()) as { error?: string };

      if (!response.ok) {
        throw new Error(payload.error || "Unable to update provider");
      }

      setMessage("Identity provider configuration saved.");
      router.refresh();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Unable to update provider");
    } finally {
      setPending(false);
    }
  }

  function resetForm() {
    setForm(initialState);
    setError(null);
    setMessage("Reverted local edits.");
  }

  return (
    <form className="detail-section stack" onSubmit={handleSubmit}>
      <div className="section-header compact-section-header">
        <span className="eyebrow">Provider configuration</span>
        <h2>Edit staged SSO settings</h2>
        <p>{provider.kindLabel} · {provider.organizationName}</p>
      </div>

      <div className="form-grid two-column-form">
        <label className="field">
          <span>Provider name</span>
          <input value={form.name} onChange={(event) => updateField("name", event.target.value)} required />
        </label>

        <label className="field">
          <span>Button label</span>
          <input value={form.buttonLabel} onChange={(event) => updateField("buttonLabel", event.target.value)} placeholder="Continue with provider" />
        </label>

        <label className="field field-full">
          <span>Summary</span>
          <textarea value={form.summary} onChange={(event) => updateField("summary", event.target.value)} placeholder="How this provider is used inside the trust workflow" />
        </label>

        <label className="field">
          <span>Client ID</span>
          <input value={form.clientId} onChange={(event) => updateField("clientId", event.target.value)} placeholder="client-id-local" />
        </label>

        <label className="field">
          <span>Scopes</span>
          <input value={form.scopes} onChange={(event) => updateField("scopes", event.target.value)} placeholder="openid profile email groups" />
        </label>

        <label className="field field-full">
          <span>Discovery URL</span>
          <input value={form.discoveryUrl} onChange={(event) => updateField("discoveryUrl", event.target.value)} placeholder="https://issuer.example/.well-known/openid-configuration" />
        </label>

        <label className="field">
          <span>Authorization URL</span>
          <input value={form.authorizationUrl} onChange={(event) => updateField("authorizationUrl", event.target.value)} placeholder="https://issuer.example/authorize" />
        </label>

        <label className="field">
          <span>Token URL</span>
          <input value={form.tokenUrl} onChange={(event) => updateField("tokenUrl", event.target.value)} placeholder="https://issuer.example/token" />
        </label>

        <label className="field field-full">
          <span>User info URL</span>
          <input value={form.userInfoUrl} onChange={(event) => updateField("userInfoUrl", event.target.value)} placeholder="https://issuer.example/userinfo" />
        </label>
      </div>

      <label className="field-checkbox">
        <input
          className="checkbox-input"
          type="checkbox"
          checked={form.enabled}
          onChange={(event) => updateField("enabled", event.target.checked)}
        />
        <span>Provider is enabled for staged local sign-in</span>
      </label>

      {error ? <div className="notice notice-error">{error}</div> : null}
      {message ? <div className="notice notice-success">{message}</div> : null}

      <div className="card-actions">
        <button type="submit" className="button button-primary" disabled={pending}>
          {pending ? "Saving..." : "Save provider config"}
        </button>
        <button type="button" className="button button-secondary" onClick={resetForm} disabled={pending}>
          Reset fields
        </button>
      </div>
    </form>
  );
}
