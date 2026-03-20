"use client";

import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";

type DemoCredential = {
  id: string;
  email: string;
  name: string;
  role: string;
  title: string;
  organizationSlug?: string | null;
  passwordHint: string;
};

interface LoginFormProps {
  demos: DemoCredential[];
}

export function LoginForm({ demos }: LoginFormProps) {
  const router = useRouter();
  const [email, setEmail] = useState(demos[0]?.email ?? "");
  const [password, setPassword] = useState(demos[0]?.passwordHint ?? "");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(null);

    try {
      const response = await fetch("/api/session", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ email, password })
      });

      const payload = (await response.json()) as { error?: string; redirectTo?: string };

      if (!response.ok || !payload.redirectTo) {
        throw new Error(payload.error || "Unable to sign in");
      }

      router.push(payload.redirectTo);
      router.refresh();
    } catch (signInError) {
      setError(signInError instanceof Error ? signInError.message : "Unable to sign in");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="stack">
      <form className="detail-section stack" onSubmit={signIn}>
        <div className="section-header compact-section-header">
          <span className="eyebrow">Email and password</span>
          <h2>Sign in</h2>
          <p>Use the local auth path for reviewers, operators, and organization admins.</p>
        </div>

        <div className="form-grid two-column-form">
          <label className="field">
            <span>Email</span>
            <input value={email} onChange={(event) => setEmail(event.target.value)} placeholder="maya@openmodelhub.local" />
          </label>
          <label className="field">
            <span>Password</span>
            <input type="password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="reviewer123" />
          </label>
        </div>

        {error ? <div className="notice notice-error">{error}</div> : null}

        <div className="card-actions">
          <button type="submit" className="button button-primary" disabled={pending}>
            {pending ? "Signing in..." : "Sign in"}
          </button>
        </div>
      </form>

      <div className="catalog-grid login-grid">
        {demos.map((demo) => (
          <article key={demo.id} className="catalog-card">
            <div className="card-topline">
              <span className="pill pill-strong">{demo.role === "reviewer" ? "Reviewer" : "Org admin"}</span>
              <span className="muted">{demo.title}</span>
            </div>
            <div className="card-heading">
              <div>
                <h3>{demo.name}</h3>
                <p>{demo.email}</p>
              </div>
            </div>
            <p className="card-summary">
              Password: <code>{demo.passwordHint}</code>
              {demo.organizationSlug ? ` · Workspace: ${demo.organizationSlug}` : ""}
            </p>
            <div className="card-actions">
              <button
                type="button"
                className="button button-secondary"
                onClick={() => {
                  setEmail(demo.email);
                  setPassword(demo.passwordHint);
                }}
              >
                Use credentials
              </button>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
