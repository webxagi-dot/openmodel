"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";

type DeploymentRunItem = {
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
};

type DeploymentRunsPanelProps = {
  runs: DeploymentRunItem[];
  selectedRunId?: string | null;
};

type DraftState = {
  summary: string;
  logExcerpt: string;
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
        { label: "Fail preflight", status: "failed", tone: "secondary", failureCategory: "env_invalid" }
      ];
    case "running":
      return [
        { label: "Heartbeat", status: "running", tone: "secondary" },
        { label: "Move to verify", status: "verifying", tone: "primary" },
        { label: "Fail bootstrap", status: "failed", tone: "secondary", failureCategory: "bootstrap_failed" }
      ];
    case "verifying":
      return [
        { label: "Mark succeeded", status: "succeeded", tone: "primary" },
        { label: "Fail verify", status: "failed", tone: "secondary", failureCategory: "verification_failed" }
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

export function DeploymentRunsPanel({ runs, selectedRunId }: DeploymentRunsPanelProps) {
  const router = useRouter();
  const [pending, setPending] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Record<string, DraftState>>(
    Object.fromEntries(
      runs.map((run) => [
        run.id,
        {
          summary: run.summary ?? "",
          logExcerpt: run.logExcerpt ?? ""
        }
      ])
    )
  );

  const orderedRuns = useMemo(() => {
    if (!selectedRunId) {
      return runs;
    }

    const selected = runs.find((run) => run.id === selectedRunId);

    if (!selected) {
      return runs;
    }

    return [selected, ...runs.filter((run) => run.id !== selectedRunId)];
  }, [runs, selectedRunId]);

  function updateDraft(id: string, key: keyof DraftState, value: string) {
    setDrafts((current) => ({
      ...current,
      [id]: {
        summary: current[id]?.summary ?? "",
        logExcerpt: current[id]?.logExcerpt ?? "",
        [key]: value
      }
    }));
  }

  async function updateRun(id: string, status: string, failureCategory?: string) {
    setPending(`${id}:${status}`);
    setMessage(null);
    setError(null);

    try {
      const draft = drafts[id] ?? { summary: "", logExcerpt: "" };
      const response = await fetch(`/api/deployments/runs/${id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          status,
          summary: draft.summary,
          logExcerpt: draft.logExcerpt,
          failureCategory
        })
      });
      const payload = (await response.json()) as { error?: string; run?: { title: string; status: string } };

      if (!response.ok || !payload.run) {
        throw new Error(payload.error || "Unable to update deployment run");
      }

      setMessage(`${payload.run.title} updated to ${payload.run.status.replaceAll("_", " ")}.`);
      router.refresh();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Unable to update deployment run");
    } finally {
      setPending(null);
    }
  }

  if (!runs.length) {
    return <div className="notice notice-info">No tracked deployment runs yet. Queue one from deployment studio to start building execution history.</div>;
  }

  return (
    <div className="stack small-gap">
      <div className="catalog-grid">
        {orderedRuns.map((run) => {
          const destination = run.destination ?? run.destinationSnapshot ?? null;
          const actions = getStatusActions(run.status);
          const isSelected = selectedRunId === run.id;

          return (
            <article key={run.id} className={`catalog-card stack small-gap${isSelected ? " card-selected" : ""}`}>
              <div className="card-topline">
                <span className={`status status-${run.status}`}>{run.status.replaceAll("_", " ")}</span>
                <span className={`status status-${run.healthStatus}`}>{run.healthStatus.replaceAll("_", " ")}</span>
              </div>
              <div className="card-heading">
                <div>
                  <h3>{run.title}</h3>
                  <p>
                    {run.modelSlug} · {run.modelPresetId}
                    {run.skillSlug ? ` · ${run.skillSlug}${run.skillPresetId ? ` (${run.skillPresetId})` : ""}` : ""}
                  </p>
                </div>
              </div>
              <div className="stack small-gap">
                <span>{run.summary || "No operator summary yet."}</span>
                <span className="muted">{run.currentStep || "Waiting for execution"}</span>
                {run.failureCategory ? <span className="muted">Failure: {run.failureCategory.replaceAll("_", " ")}</span> : null}
                <span className="muted">
                  {destination
                    ? `${destination.name} · ${destination.host}:${destination.sshPort}`
                    : "Generic adapter without a saved destination"}
                </span>
                <span className="muted">
                  Requested {formatTimestamp(run.createdAt)}
                  {run.requestedBy ? ` by ${run.requestedBy.name}` : ""}
                </span>
              </div>
              <div className="stat-row">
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
              <div className="list-card code-card compact-code-card">
                <code>{run.commandPreview || run.launchCommand}</code>
              </div>
              <label className="field field-full">
                <span>Operator summary</span>
                <textarea
                  value={drafts[run.id]?.summary ?? ""}
                  onChange={(event) => updateDraft(run.id, "summary", event.target.value)}
                  placeholder="Capture what happened, who approved it, or what needs attention next."
                />
              </label>
              <label className="field field-full">
                <span>Log excerpt</span>
                <textarea
                  value={drafts[run.id]?.logExcerpt ?? ""}
                  onChange={(event) => updateDraft(run.id, "logExcerpt", event.target.value)}
                  placeholder="Paste a short SSH, compose, or systemd excerpt for handoff context."
                />
              </label>
              <div className="card-actions">
                {actions.map((action) => (
                  <button
                    key={`${run.id}:${action.status}:${action.label}`}
                    type="button"
                    className={`button ${action.tone === "primary" ? "button-primary" : "button-secondary"}`}
                    onClick={() => updateRun(run.id, action.status, action.failureCategory)}
                    disabled={Boolean(pending)}
                  >
                    {pending === `${run.id}:${action.status}` ? "Saving..." : action.label}
                  </button>
                ))}
                <button
                  type="button"
                  className="button button-secondary"
                  onClick={() => updateRun(run.id, run.status, run.failureCategory ?? undefined)}
                  disabled={Boolean(pending)}
                >
                  {pending === `${run.id}:${run.status}` ? "Saving..." : "Save notes"}
                </button>
                <Link href={`/deployments/${run.id}`} className="button button-secondary">
                  Run detail
                </Link>
                <Link href={run.studioHref} className="button button-secondary">
                  Open in studio
                </Link>
                <Link href={run.bundleHref} className="button button-secondary">
                  Bundle
                </Link>
              </div>
            </article>
          );
        })}
      </div>
      {error ? <div className="notice notice-error">{error}</div> : null}
      {message ? <div className="notice notice-success">{message}</div> : null}
    </div>
  );
}
