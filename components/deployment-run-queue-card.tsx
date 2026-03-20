"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

type DeploymentRunQueuePayload = {
  modelSlug: string;
  modelPresetId: string;
  skillSlug?: string | null;
  skillPresetId?: string | null;
  destinationId?: string | null;
};

type DeploymentRunQueueCardProps = {
  canQueue: boolean;
  disabledMessage?: string | null;
  queuePayload: DeploymentRunQueuePayload;
  adapterLabel: string;
  launchCommand: string;
  summary: string;
  destinationName?: string | null;
  latestRun?: {
    id: string;
    title: string;
    status: string;
    updatedAt: string;
  } | null;
};

function formatTimestamp(value: string) {
  return new Date(value).toLocaleString();
}

export function DeploymentRunQueueCard({
  canQueue,
  disabledMessage,
  queuePayload,
  adapterLabel,
  launchCommand,
  summary,
  destinationName,
  latestRun
}: DeploymentRunQueueCardProps) {
  const router = useRouter();
  const [pending, setPending] = useState<"queue" | "start" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [createdRunId, setCreatedRunId] = useState<string | null>(null);

  async function queueRun(executeNow: boolean) {
    setPending(executeNow ? "start" : "queue");
    setError(null);
    setMessage(null);

    try {
      const response = await fetch("/api/deployments/runs", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          ...queuePayload,
          executeNow
        })
      });
      const payload = (await response.json()) as { error?: string; run?: { id: string; title: string } };

      if (!response.ok || !payload.run) {
        throw new Error(payload.error || "Unable to queue deployment run");
      }

      setCreatedRunId(payload.run.id);
      setMessage(executeNow ? `${payload.run.title} started in deployment control.` : `${payload.run.title} queued in deployment history.`);
      router.refresh();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Unable to queue deployment run");
    } finally {
      setPending(null);
    }
  }

  return (
    <article className="stack small-gap">
      <h3>Tracked launch</h3>
      <div className="notice notice-info">
        {destinationName ? `${destinationName} · ${adapterLabel}` : `${adapterLabel} · generic adapter`}
      </div>
      <div className="list-card">
        <strong>{summary}</strong>
      </div>
      <div className="list-card code-card compact-code-card">
        <code>{launchCommand}</code>
      </div>
      {latestRun ? (
        <div className="list-card">
          <span>
            Latest tracked run: <strong>{latestRun.title}</strong>
          </span>
          <span className={`status status-${latestRun.status}`}>{latestRun.status.replaceAll("_", " ")}</span>
          <span className="muted">Updated {formatTimestamp(latestRun.updatedAt)}</span>
        </div>
      ) : null}
      <div className="card-actions">
        <button type="button" className="button button-primary" onClick={() => queueRun(true)} disabled={!canQueue || Boolean(pending)}>
          {pending === "start" ? "Starting..." : "Queue and start"}
        </button>
        <button type="button" className="button button-secondary" onClick={() => queueRun(false)} disabled={!canQueue || Boolean(pending)}>
          {pending === "queue" ? "Queuing..." : "Queue only"}
        </button>
        <Link href={createdRunId ? `/deployments/${createdRunId}` : "/deployments"} className="button button-secondary">
          Open deployment history
        </Link>
      </div>
      {!canQueue && disabledMessage ? <div className="notice notice-info">{disabledMessage}</div> : null}
      {error ? <div className="notice notice-error">{error}</div> : null}
      {message ? <div className="notice notice-success">{message}</div> : null}
    </article>
  );
}
