"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

type LoginUser = {
  id: string;
  name: string;
  email: string;
  role: "reviewer" | "org_admin";
  title: string;
  organizationSlug?: string;
};

interface LoginPanelProps {
  users: LoginUser[];
}

export function LoginPanel({ users }: LoginPanelProps) {
  const router = useRouter();
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function signIn(userId: string) {
    setPendingId(userId);
    setError(null);

    try {
      const response = await fetch("/api/session", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ userId })
      });

      const payload = (await response.json()) as { error?: string; redirectTo?: string };

      if (!response.ok || !payload.redirectTo) {
        throw new Error(payload.error || "Unable to sign in");
      }

      router.push(payload.redirectTo);
      router.refresh();
    } catch (signInError) {
      setError(signInError instanceof Error ? signInError.message : "Unable to sign in");
      setPendingId(null);
    }
  }

  return (
    <div className="catalog-grid login-grid">
      {users.map((user) => (
        <article key={user.id} className="catalog-card">
          <div className="card-topline">
            <span className="pill pill-strong">{user.role === "reviewer" ? "Reviewer" : "Organization"}</span>
            <span className="muted">{user.title}</span>
          </div>
          <div className="card-heading">
            <div>
              <h3>{user.name}</h3>
              <p>{user.email}</p>
            </div>
          </div>
          <p className="card-summary">
            {user.role === "reviewer"
              ? "Access the review queue, assign reviewers, and update release status."
              : `Manage releases and track reviews for ${user.organizationSlug}.`}
          </p>
          <div className="card-actions">
            <button
              type="button"
              className="button button-primary"
              onClick={() => signIn(user.id)}
              disabled={pendingId !== null}
            >
              {pendingId === user.id ? "Signing in..." : "Continue as this user"}
            </button>
          </div>
        </article>
      ))}
      {error ? <div className="notice notice-error field-full">{error}</div> : null}
    </div>
  );
}
