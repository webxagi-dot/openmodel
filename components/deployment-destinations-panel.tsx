"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useMemo, useState } from "react";

type DeploymentDestinationItem = {
  id: string;
  name: string;
  kind: string;
  host: string;
  sshPort: number;
  remoteUser?: string | null;
  remotePath: string;
  environment?: string | null;
  region?: string | null;
  gpuClass?: string | null;
  notes?: string | null;
  isPrimary: boolean;
  healthStatus: string;
  currentReleaseTitle?: string | null;
  currentRunId?: string | null;
  lastHealthyRunId?: string | null;
  lastHealthyAt?: string | null;
  createdAt: string;
  updatedAt: string;
  organization: {
    slug: string;
    name: string;
  };
  createdBy?: {
    id: string;
    name: string;
    email: string;
  } | null;
  latestRun?: {
    id: string;
    title: string;
    status: string;
    adapterLabel: string;
    summary?: string | null;
    modelSlug: string;
    skillSlug?: string | null;
    healthStatus: string;
    currentStep?: string | null;
    updatedAt: string;
    finishedAt?: string | null;
  } | null;
  latestSuccessfulRun?: {
    id: string;
    title: string;
    status: string;
    adapterLabel: string;
    summary?: string | null;
    modelSlug: string;
    skillSlug?: string | null;
    healthStatus: string;
    currentStep?: string | null;
    updatedAt: string;
    finishedAt?: string | null;
  } | null;
};

type DeploymentDestinationsPanelProps = {
  destinations: DeploymentDestinationItem[];
};

const kindLabels: Record<string, string> = {
  ssh: "SSH handoff",
  docker_compose: "Docker Compose host",
  systemd: "Linux service host"
};

const emptyForm = {
  name: "",
  kind: "ssh",
  host: "",
  sshPort: 22,
  remoteUser: "ubuntu",
  remotePath: "/srv/open-model-hub/open-stack",
  environment: "staging",
  region: "",
  gpuClass: "",
  notes: "",
  isPrimary: false
};

function formatTimestamp(value: string | null) {
  return value ? new Date(value).toLocaleString() : "—";
}

export function DeploymentDestinationsPanel({ destinations }: DeploymentDestinationsPanelProps) {
  const router = useRouter();
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const primaryDestination = useMemo(() => destinations.find((item) => item.isPrimary) ?? null, [destinations]);

  function updateField<Key extends keyof typeof emptyForm>(key: Key, value: (typeof emptyForm)[Key]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  function resetForm() {
    setEditingId(null);
    setForm(emptyForm);
    setError(null);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const intent = editingId ? `update:${editingId}` : "create";
    setPending(intent);
    setError(null);
    setMessage(null);

    try {
      const response = await fetch(editingId ? `/api/deployment-destinations/${editingId}` : "/api/deployment-destinations", {
        method: editingId ? "PATCH" : "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify(form)
      });
      const payload = (await response.json()) as { error?: string };

      if (!response.ok) {
        throw new Error(payload.error || "Unable to save deployment destination");
      }

      setMessage(editingId ? "Deployment destination updated." : "Deployment destination created.");
      resetForm();
      router.refresh();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Unable to save deployment destination");
    } finally {
      setPending(null);
    }
  }

  async function removeDestination(id: string) {
    setPending(`delete:${id}`);
    setError(null);
    setMessage(null);

    try {
      const response = await fetch(`/api/deployment-destinations/${id}`, {
        method: "DELETE"
      });
      const payload = (await response.json()) as { error?: string };

      if (!response.ok) {
        throw new Error(payload.error || "Unable to delete deployment destination");
      }

      if (editingId === id) {
        resetForm();
      }

      setMessage("Deployment destination removed.");
      router.refresh();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Unable to delete deployment destination");
    } finally {
      setPending(null);
    }
  }

  function startEditing(destination: DeploymentDestinationItem) {
    setEditingId(destination.id);
    setForm({
      name: destination.name,
      kind: destination.kind,
      host: destination.host,
      sshPort: destination.sshPort,
      remoteUser: destination.remoteUser ?? "",
      remotePath: destination.remotePath,
      environment: destination.environment ?? "",
      region: destination.region ?? "",
      gpuClass: destination.gpuClass ?? "",
      notes: destination.notes ?? "",
      isPrimary: destination.isPrimary
    });
    setError(null);
    setMessage(null);
  }

  return (
    <div className="stack small-gap">
      <article className="detail-section stack small-gap">
        <div className="card-actions">
          <div>
            <h2>Register a deployment destination</h2>
            <p>Capture the host details once so deployment studio can generate reusable, destination-aware launch commands.</p>
          </div>
          {primaryDestination ? (
            <div className="notice notice-info">Primary destination: {primaryDestination.name} · {primaryDestination.host}</div>
          ) : null}
        </div>

        <form className="stack small-gap" onSubmit={handleSubmit}>
          <div className="toolbar toolbar-wide">
            <label className="field">
              <span>Name</span>
              <input value={form.name} onChange={(event) => updateField("name", event.target.value)} placeholder="Atlas staging GPU" />
            </label>
            <label className="field">
              <span>Kind</span>
              <select value={form.kind} onChange={(event) => updateField("kind", event.target.value)}>
                <option value="ssh">SSH handoff</option>
                <option value="docker_compose">Docker Compose host</option>
                <option value="systemd">Linux service host</option>
              </select>
            </label>
          </div>

          <div className="toolbar toolbar-wide">
            <label className="field">
              <span>Host</span>
              <input value={form.host} onChange={(event) => updateField("host", event.target.value)} placeholder="gpu-staging.internal" />
            </label>
            <label className="field">
              <span>SSH port</span>
              <input
                type="number"
                min={1}
                max={65535}
                value={form.sshPort}
                onChange={(event) => updateField("sshPort", Number(event.target.value) || 22)}
              />
            </label>
          </div>

          <div className="toolbar toolbar-wide">
            <label className="field">
              <span>Remote user</span>
              <input value={form.remoteUser} onChange={(event) => updateField("remoteUser", event.target.value)} placeholder="ubuntu" />
            </label>
            <label className="field">
              <span>Remote path</span>
              <input value={form.remotePath} onChange={(event) => updateField("remotePath", event.target.value)} placeholder="/srv/open-model-hub/atlas-staging" />
            </label>
          </div>

          <div className="toolbar toolbar-wide">
            <label className="field">
              <span>Environment</span>
              <input value={form.environment} onChange={(event) => updateField("environment", event.target.value)} placeholder="staging" />
            </label>
            <label className="field">
              <span>Region</span>
              <input value={form.region} onChange={(event) => updateField("region", event.target.value)} placeholder="us-west" />
            </label>
          </div>

          <div className="toolbar toolbar-wide">
            <label className="field">
              <span>GPU class</span>
              <input value={form.gpuClass} onChange={(event) => updateField("gpuClass", event.target.value)} placeholder="A100 80GB" />
            </label>
            <label className="field field-full">
              <span>Notes</span>
              <textarea
                value={form.notes}
                onChange={(event) => updateField("notes", event.target.value)}
                placeholder="Used for nightly stack validation and product QA."
              />
            </label>
          </div>

          <label className="checkbox-row field-full">
            <input type="checkbox" checked={form.isPrimary} onChange={(event) => updateField("isPrimary", event.target.checked)} />
            <span>Make this the default destination in deployment studio</span>
          </label>

          <div className="card-actions">
            <button type="submit" className="button button-primary" disabled={pending === "create" || pending?.startsWith("update:")}>
              {editingId ? (pending?.startsWith("update:") ? "Saving..." : "Save destination") : pending === "create" ? "Saving..." : "Create destination"}
            </button>
            <button
              type="button"
              className="button button-secondary"
              onClick={resetForm}
              disabled={!editingId && JSON.stringify(form) === JSON.stringify(emptyForm)}
            >
              {editingId ? "Cancel editing" : "Reset form"}
            </button>
            <Link href="/deploy" className="button button-secondary">
              Open deployment studio
            </Link>
            <Link href="/deployments" className="button button-secondary">
              Open deployment history
            </Link>
          </div>
        </form>

        {error ? <div className="notice notice-error">{error}</div> : null}
        {message ? <div className="notice notice-success">{message}</div> : null}
      </article>

      <article className="detail-section stack small-gap">
        <div className="card-actions">
          <div>
            <h2>Saved deployment destinations</h2>
            <p>Pick a saved host in deployment studio to generate destination-specific launch commands and track its latest deployment health.</p>
          </div>
        </div>

        <div className="catalog-grid">
          {destinations.length ? (
            destinations.map((destination) => (
              <div key={destination.id} className="catalog-card stack small-gap">
                <div className="card-topline">
                  <span className={`pill ${destination.isPrimary ? "pill-strong" : "pill-subtle"}`}>
                    {destination.isPrimary ? "Primary" : kindLabels[destination.kind] ?? destination.kind}
                  </span>
                  <span className={`status status-${destination.healthStatus}`}>{destination.healthStatus.replaceAll("_", " ")}</span>
                </div>
                <div className="card-heading">
                  <div>
                    <h3>{destination.name}</h3>
                    <p>{destination.host}:{destination.sshPort}</p>
                  </div>
                </div>
                <p className="card-summary">{destination.remotePath}</p>
                <div className="stack small-gap">
                  <span className="muted">
                    {[destination.environment, destination.region, destination.gpuClass].filter(Boolean).join(" · ") || "No environment metadata yet"}
                  </span>
                  {destination.currentReleaseTitle ? (
                    <div className="list-card">
                      <strong>Current release</strong>
                      <span>{destination.currentReleaseTitle}</span>
                      <span className="muted">Healthy at {formatTimestamp(destination.lastHealthyAt ?? null)}</span>
                    </div>
                  ) : (
                    <div className="notice notice-info">No healthy release is recorded for this destination yet.</div>
                  )}
                  {destination.notes ? <span>{destination.notes}</span> : null}
                  {destination.latestRun ? (
                    <div className="list-card">
                      <span className={`status status-${destination.latestRun.status}`}>{destination.latestRun.status.replaceAll("_", " ")}</span>
                      <strong>{destination.latestRun.title}</strong>
                      <span>{destination.latestRun.currentStep || "No active stage"}</span>
                      <span className="muted">Updated {formatTimestamp(destination.latestRun.updatedAt)}</span>
                      {destination.latestRun.summary ? <span>{destination.latestRun.summary}</span> : null}
                    </div>
                  ) : null}
                  {destination.latestSuccessfulRun && destination.latestSuccessfulRun.id !== destination.latestRun?.id ? (
                    <div className="list-card">
                      <strong>Last healthy run</strong>
                      <span>{destination.latestSuccessfulRun.title}</span>
                      <span className="muted">Finished {formatTimestamp(destination.latestSuccessfulRun.finishedAt ?? null)}</span>
                    </div>
                  ) : null}
                  <span className="muted">
                    Updated {formatTimestamp(destination.updatedAt)}{destination.createdBy ? ` by ${destination.createdBy.name}` : ""}
                  </span>
                </div>
                <div className="card-actions">
                  <Link href={`/deploy?destination=${destination.id}`} className="button button-secondary button-small">
                    Open in studio
                  </Link>
                  {destination.latestRun ? (
                    <Link href={`/deployments/${destination.latestRun.id}`} className="button button-secondary button-small">
                      Latest run
                    </Link>
                  ) : (
                    <Link href="/deployments" className="button button-secondary button-small">
                      History
                    </Link>
                  )}
                  <button type="button" className="button button-secondary button-small" onClick={() => startEditing(destination)}>
                    Edit
                  </button>
                  <button
                    type="button"
                    className="button button-secondary button-small"
                    onClick={() => removeDestination(destination.id)}
                    disabled={pending === `delete:${destination.id}`}
                  >
                    {pending === `delete:${destination.id}` ? "Deleting..." : "Delete"}
                  </button>
                </div>
              </div>
            ))
          ) : (
            <div className="notice notice-info">No deployment destinations saved yet. Create one above to personalize remote deploy commands.</div>
          )}
        </div>
      </article>
    </div>
  );
}
