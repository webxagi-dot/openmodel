"use client";

import { useRouter } from "next/navigation";
import { FormEvent, useMemo, useState } from "react";

type WorkspaceMember = {
  id: string;
  name: string;
  email: string;
  title: string;
  role: string;
};

type WorkspaceInvite = {
  id: string;
  email: string;
  name?: string | null;
  title?: string | null;
  note?: string | null;
  status: string;
  effectiveStatus: string;
  invitedByName?: string | null;
  createdAt: string;
  expiresAt: string;
  acceptedAt?: string | null;
};

type WorkspaceTeamPanelProps = {
  workspaceSlug: string;
  members: WorkspaceMember[];
  invites: WorkspaceInvite[];
  canManageWorkspace: boolean;
};

const expiryOptions = [3, 7, 14, 30] as const;

function formatTimestamp(value?: string | null) {
  if (!value) {
    return "—";
  }

  return new Date(value).toLocaleString();
}

function getInviteStatusLabel(status: string) {
  return status.replaceAll("_", " ");
}

export function WorkspaceTeamPanel({
  workspaceSlug,
  members,
  invites,
  canManageWorkspace
}: WorkspaceTeamPanelProps) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [title, setTitle] = useState("");
  const [note, setNote] = useState("");
  const [expiresInDays, setExpiresInDays] = useState<(typeof expiryOptions)[number]>(7);
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const pendingCount = useMemo(
    () => invites.filter((invite) => invite.effectiveStatus === "pending").length,
    [invites]
  );

  async function createInvite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending("create");
    setError(null);
    setMessage(null);

    try {
      const response = await fetch(`/api/workspaces/${workspaceSlug}/invites`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          email,
          name,
          title,
          note,
          expiresInDays
        })
      });
      const payload = (await response.json()) as { error?: string };

      if (!response.ok) {
        throw new Error(payload.error || "Unable to create invite");
      }

      setEmail("");
      setName("");
      setTitle("");
      setNote("");
      setExpiresInDays(7);
      setMessage("Workspace invite created.");
      router.refresh();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Unable to create invite");
    } finally {
      setPending(null);
    }
  }

  async function revokeInvite(inviteId: string) {
    setPending(`revoke:${inviteId}`);
    setError(null);
    setMessage(null);

    try {
      const response = await fetch(`/api/workspace-invites/${inviteId}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ status: "revoked" })
      });
      const payload = (await response.json()) as { error?: string };

      if (!response.ok) {
        throw new Error(payload.error || "Unable to revoke invite");
      }

      setMessage("Workspace invite revoked.");
      router.refresh();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Unable to revoke invite");
    } finally {
      setPending(null);
    }
  }

  return (
    <div className="stack">
      <article className="detail-section stack">
        <div className="card-actions">
          <div>
            <h2>Team access</h2>
            <p>{members.length} workspace operators · {pendingCount} pending invites</p>
          </div>
        </div>
        <div className="catalog-grid">
          {members.map((member) => (
            <div key={member.id} className="catalog-card stack small-gap">
              <div className="card-topline">
                <span className="pill pill-subtle">{member.role.replaceAll("_", " ")}</span>
              </div>
              <div className="card-heading">
                <div>
                  <h3>{member.name}</h3>
                  <p>{member.title}</p>
                </div>
              </div>
              <p className="card-summary">{member.email}</p>
            </div>
          ))}
        </div>
      </article>

      <article className="detail-section stack">
        <div className="card-actions">
          <div>
            <h2>Pending and historical invites</h2>
            <p>Track workspace access changes locally before wiring real email delivery and acceptance flows.</p>
          </div>
        </div>

        {canManageWorkspace ? (
          <form className="stack small-gap" onSubmit={createInvite}>
            <div className="form-grid two-column-form">
              <label className="field">
                <span>Email</span>
                <input value={email} onChange={(event) => setEmail(event.target.value)} placeholder="new-admin@example.org" required />
              </label>
              <label className="field">
                <span>Name</span>
                <input value={name} onChange={(event) => setName(event.target.value)} placeholder="Optional display name" />
              </label>
              <label className="field">
                <span>Title</span>
                <input value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Release operations lead" />
              </label>
              <label className="field">
                <span>Expires in</span>
                <select value={expiresInDays} onChange={(event) => setExpiresInDays(Number(event.target.value) as (typeof expiryOptions)[number])}>
                  {expiryOptions.map((value) => (
                    <option key={value} value={value}>
                      {value} days
                    </option>
                  ))}
                </select>
              </label>
              <label className="field field-full">
                <span>Invite note</span>
                <textarea value={note} onChange={(event) => setNote(event.target.value)} placeholder="Explain why this operator needs workspace access." />
              </label>
            </div>
            <div className="card-actions">
              <button type="submit" className="button button-primary" disabled={pending === "create"}>
                {pending === "create" ? "Inviting..." : "Invite workspace operator"}
              </button>
            </div>
          </form>
        ) : (
          <div className="notice notice-info">Only workspace operators from this organization can issue or revoke invites.</div>
        )}

        {error ? <div className="notice notice-error">{error}</div> : null}
        {message ? <div className="notice notice-success">{message}</div> : null}

        <div className="table-shell">
          <table className="benchmark-table">
            <thead>
              <tr>
                <th>Email</th>
                <th>Proposed member</th>
                <th>Status</th>
                <th>Invited by</th>
                <th>Expires</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {invites.length ? (
                invites.map((invite) => (
                  <tr key={invite.id}>
                    <td>
                      <strong>{invite.email}</strong>
                      {invite.note ? <p className="table-subcopy">{invite.note}</p> : null}
                    </td>
                    <td>{[invite.name, invite.title].filter(Boolean).join(" · ") || "—"}</td>
                    <td>
                      <span className={`status status-${invite.effectiveStatus}`}>{getInviteStatusLabel(invite.effectiveStatus)}</span>
                    </td>
                    <td>{invite.invitedByName || "System"}</td>
                    <td>
                      {formatTimestamp(invite.expiresAt)}
                      {invite.acceptedAt ? <p className="table-subcopy">Accepted {formatTimestamp(invite.acceptedAt)}</p> : null}
                    </td>
                    <td>
                      {canManageWorkspace && invite.effectiveStatus === "pending" ? (
                        <button
                          type="button"
                          className="button button-secondary button-small"
                          onClick={() => revokeInvite(invite.id)}
                          disabled={pending === `revoke:${invite.id}`}
                        >
                          {pending === `revoke:${invite.id}` ? "Revoking..." : "Revoke"}
                        </button>
                      ) : (
                        <span className="muted">—</span>
                      )}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={6}>No workspace invites yet.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </article>
    </div>
  );
}
