"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

type DeploymentRunDetail = {
  id: string;
  title: string;
  status: string;
  adapterLabel: string;
  launchCommand: string;
  commandPreview?: string | null;
  summary?: string | null;
  logExcerpt?: string | null;
  createdAt: string;
  updatedAt: string;
  startedAt?: string | null;
  finishedAt?: string | null;
  lastHeartbeatAt?: string | null;
  modelSlug: string;
  modelPresetId: string;
  skillSlug?: string | null;
  skillPresetId?: string | null;
  currentStep?: string | null;
  healthStatus: string;
  failureCategory?: string | null;
  rollbackOfRunId?: string | null;
  timeline: Array<{
    id: string;
    label: string;
    detail: string;
    status: string;
    startedAt?: string | null;
    finishedAt?: string | null;
  }>;
  requestedBy?: {
    name: string;
    email: string;
    title: string;
  } | null;
  destination?: {
    id: string;
    name: string;
    kind: string;
    host: string;
    sshPort: number;
    environment?: string | null;
    region?: string | null;
    gpuClass?: string | null;
    healthStatus: string;
    currentReleaseTitle?: string | null;
    currentRunId?: string | null;
    lastHealthyRunId?: string | null;
    lastHealthyAt?: string | null;
  } | null;
  destinationSnapshot?: {
    name: string;
    kind: string;
    host: string;
    sshPort: number;
    environment?: string | null;
    region?: string | null;
    gpuClass?: string | null;
  } | null;
  studioHref: string;
  bundleHref: string;
  markdownHref: string;
  jsonHref: string;
  manifestHref: string;
};

type DeploymentRunDetailPanelProps = {
  run: DeploymentRunDetail;
  canManage: boolean;
};

type StatusAction = {
  label: string;
  status: string;
  tone: "primary" | "secondary";
  failureCategory?: string;
};

function formatTimestamp(value?: string | null) {
  return value ? new Date(value).toLocaleString() : "—";
}

function formatLabel(value?: string | null) {
  return value ? value.replaceAll("_", " ") : "—";
}

function getStatusActions(status: string): StatusAction[] {
  switch (status) {
    case "queued":
      return [
        { label: "Start preflight", status: "preparing", tone: "primary" },
        { label: "Cancel", status: "canceled", tone: "secondary", failureCategory: "canceled" }
      ];
    case "preparing":
      return [
        { label: "Begin bootstrap", status: "running", tone: "primary" },
        { label: "Fail preflight", status: "failed", tone: "secondary", failureCategory: "env_invalid" },
        { label: "Cancel", status: "canceled", tone: "secondary", failureCategory: "canceled" }
      ];
    case "running":
      return [
        { label: "Heartbeat", status: "running", tone: "secondary" },
        { label: "Move to verify", status: "verifying", tone: "primary" },
        { label: "Fail bootstrap", status: "failed", tone: "secondary", failureCategory: "bootstrap_failed" },
        { label: "Cancel", status: "canceled", tone: "secondary", failureCategory: "canceled" }
      ];
    case "verifying":
      return [
        { label: "Mark succeeded", status: "succeeded", tone: "primary" },
        { label: "Healthcheck failed", status: "failed", tone: "secondary", failureCategory: "healthcheck_failed" },
        { label: "Verification failed", status: "failed", tone: "secondary", failureCategory: "verification_failed" }
      ];
    case "rollback_running":
      return [
        { label: "Mark rolled back", status: "rolled_back", tone: "primary" },
        { label: "Rollback failed", status: "failed", tone: "secondary", failureCategory: "rollback" }
      ];
    default:
      return [];
  }
}

export function DeploymentRunDetailPanel({ run, canManage }: DeploymentRunDetailPanelProps) {
  const router = useRouter();
  const [summary, setSummary] = useState(run.summary ?? "");
  const [logExcerpt, setLogExcerpt] = useState(run.logExcerpt ?? "");
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const actions = getStatusActions(run.status);
  const canRollback = Boolean(run.destination && (run.status === "failed" || run.status === "canceled"));
  const detailedDestination = run.destination ?? null;
  const destination = run.destination ?? run.destinationSnapshot ?? null;

  async function patchRun(status: string, failureCategory?: string) {
    setPending(status);
    setError(null);
    setMessage(null);

    try {
      const response = await fetch(`/api/deployments/runs/${run.id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          status,
          summary,
          logExcerpt,
          failureCategory
        })
      });
      const payload = (await response.json()) as { error?: string; run?: { id: string; title: string; status: string } };

      if (!response.ok || !payload.run) {
        throw new Error(payload.error || "Unable to update deployment run");
      }

      setMessage(`${payload.run.title} updated to ${formatLabel(payload.run.status)}.`);
      router.refresh();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Unable to update deployment run");
    } finally {
      setPending(null);
    }
  }

  async function queueRollback() {
    setPending("rollback");
    setError(null);
    setMessage(null);

    try {
      const response = await fetch(`/api/deployments/runs/${run.id}/rollback`, {
        method: "POST"
      });
      const payload = (await response.json()) as { error?: string; run?: { id: string; title: string } };

      if (!response.ok || !payload.run) {
        throw new Error(payload.error || "Unable to queue rollback");
      }

      router.push(`/deployments/${payload.run.id}`);
      router.refresh();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Unable to queue rollback");
    } finally {
      setPending(null);
    }
  }

  return (
    <div className="stack small-gap">
      <section className="detail-hero">
        <div>
          <div className="chip-row">
            <span className={`status status-${run.status}`}>{formatLabel(run.status)}</span>
            <span className={`status status-${run.healthStatus}`}>{formatLabel(run.healthStatus)}</span>
            {run.failureCategory ? <span className="pill pill-subtle">{formatLabel(run.failureCategory)}</span> : null}
          </div>
          <h1>{run.title}</h1>
          <p>{summary || "No operator summary yet."}</p>
          <div className="chip-row">
            <span className="pill">{run.adapterLabel}</span>
            <span className="pill pill-subtle">{run.currentStep || "Waiting for execution"}</span>
            {run.rollbackOfRunId ? <span className="pill pill-subtle">Rollback</span> : null}
          </div>
        </div>

        <aside className="detail-sidebar">
          <div className="score-panel">
            <span>Current step</span>
            <strong>{run.currentStep || "Queued"}</strong>
            <small>{destination ? `${destination.name} · ${destination.host}:${destination.sshPort}` : "Generic adapter"}</small>
          </div>
          <div className="stat-row compact">
            <div>
              <span>Requested</span>
              <strong>{formatTimestamp(run.createdAt)}</strong>
            </div>
            <div>
              <span>Started</span>
              <strong>{formatTimestamp(run.startedAt)}</strong>
            </div>
            <div>
              <span>Heartbeat</span>
              <strong>{formatTimestamp(run.lastHeartbeatAt)}</strong>
            </div>
            <div>
              <span>Finished</span>
              <strong>{formatTimestamp(run.finishedAt)}</strong>
            </div>
          </div>
        </aside>
      </section>

      <section className="detail-layout">
        <div className="detail-main stack">
          <article className="detail-section stack small-gap">
            <h2>Execution timeline</h2>
            {run.timeline.map((step) => (
              <div key={step.id} className="timeline-card stack small-gap">
                <div className="card-topline">
                  <span className={`status status-${step.status}`}>{formatLabel(step.status)}</span>
                  <span className="muted">{step.label}</span>
                </div>
                <div className="list-card">
                  <strong>{step.label}</strong>
                  <span>{step.detail}</span>
                  <span className="muted">
                    Started {formatTimestamp(step.startedAt)} · Finished {formatTimestamp(step.finishedAt)}
                  </span>
                </div>
              </div>
            ))}
          </article>

          <article className="detail-section stack small-gap">
            <h2>Operator notes</h2>
            <label className="field field-full">
              <span>Summary</span>
              <textarea
                value={summary}
                onChange={(event) => setSummary(event.target.value)}
                placeholder="Capture what happened, who approved it, and what should happen next."
              />
            </label>
            <label className="field field-full">
              <span>Log excerpt</span>
              <textarea
                value={logExcerpt}
                onChange={(event) => setLogExcerpt(event.target.value)}
                placeholder="Paste a short preflight, SSH, compose, or systemd log excerpt for the next operator."
              />
            </label>
            <div className="card-actions">
              <button
                type="button"
                className="button button-secondary"
                onClick={() => patchRun(run.status, run.failureCategory ?? undefined)}
                disabled={!canManage || Boolean(pending)}
              >
                {pending === run.status ? "Saving..." : "Save notes"}
              </button>
            </div>
          </article>

          <article className="detail-section stack small-gap">
            <h2>Launch command</h2>
            <div className="list-card code-card compact-code-card">
              <code>{run.launchCommand}</code>
            </div>
          </article>
        </div>

        <aside className="detail-aside stack">
          <article className="detail-section stack small-gap">
            <h2>Actions</h2>
            <div className="card-actions">
              {actions.map((action) => (
                <button
                  key={`${action.label}:${action.status}`}
                  type="button"
                  className={`button ${action.tone === "primary" ? "button-primary" : "button-secondary"}`}
                  onClick={() => patchRun(action.status, action.failureCategory)}
                  disabled={!canManage || Boolean(pending)}
                >
                  {pending === action.status ? "Saving..." : action.label}
                </button>
              ))}
              {canRollback ? (
                <button
                  type="button"
                  className="button button-secondary"
                  onClick={queueRollback}
                  disabled={!canManage || Boolean(pending)}
                >
                  {pending === "rollback" ? "Queuing rollback..." : "Queue rollback"}
                </button>
              ) : null}
              <Link href={run.studioHref} className="button button-secondary">
                Open in studio
              </Link>
              <Link href={run.bundleHref} className="button button-secondary">
                Bundle
              </Link>
              <Link href={run.markdownHref} className="button button-secondary">
                Runbook
              </Link>
              <Link href={run.jsonHref} className="button button-secondary">
                Stack JSON
              </Link>
              <Link href={run.manifestHref} className="button button-secondary">
                Manifest
              </Link>
            </div>
          </article>

          <article className="detail-section stack small-gap">
            <h2>Destination</h2>
            {destination ? (
              <div className="stack small-gap">
                <div className="list-card">
                  <strong>{destination.name}</strong>
                  <span>{destination.host}:{destination.sshPort}</span>
                  <span className={`status status-${run.healthStatus}`}>{formatLabel(run.healthStatus)}</span>
                </div>
                {detailedDestination?.currentReleaseTitle ? (
                  <div className="list-card">
                    <strong>Current release</strong>
                    <span>{detailedDestination.currentReleaseTitle}</span>
                    <span className="muted">Healthy at {formatTimestamp(detailedDestination.lastHealthyAt ?? null)}</span>
                  </div>
                ) : null}
                <div className="list-card">
                  <span>{[destination.environment, destination.region, destination.gpuClass].filter(Boolean).join(" · ") || "No environment metadata yet"}</span>
                </div>
              </div>
            ) : (
              <div className="notice notice-info">This run uses a generic adapter and has no saved destination record.</div>
            )}
          </article>

          {run.requestedBy ? (
            <article className="detail-section stack small-gap">
              <h2>Requested by</h2>
              <div className="list-card">
                <strong>{run.requestedBy.name}</strong>
                <span>{run.requestedBy.title}</span>
                <span className="muted">{run.requestedBy.email}</span>
              </div>
            </article>
          ) : null}
        </aside>
      </section>

      {error ? <div className="notice notice-error">{error}</div> : null}
      {message ? <div className="notice notice-success">{message}</div> : null}
    </div>
  );
}
