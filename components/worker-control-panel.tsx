"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

type WorkerCard = {
  slug: string;
  label: string;
  enabled: boolean;
  effectiveStatus: string;
  queuedJobsCount: number;
  resolvedScopeLabel: string;
  lastSummary?: string | null;
};

type WorkerControlPanelProps = {
  workers: WorkerCard[];
};

const runLimitOptions = [5, 10, 20] as const;

function getStatusLabel(status: string) {
  return status.replaceAll("_", " ");
}

export function WorkerControlPanel({ workers }: WorkerControlPanelProps) {
  const router = useRouter();
  const [runLimit, setRunLimit] = useState<(typeof runLimitOptions)[number]>(10);
  const [pending, setPending] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function sendHeartbeat(slug: string) {
    setPending(`heartbeat:${slug}`);
    setMessage(null);
    setError(null);

    try {
      const response = await fetch(`/api/workers/${slug}/heartbeat`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({})
      });
      const payload = (await response.json()) as { error?: string; worker?: { label: string } };

      if (!response.ok || !payload.worker) {
        throw new Error(payload.error || "Unable to heartbeat worker");
      }

      setMessage(`Heartbeat recorded for ${payload.worker.label}.`);
      router.refresh();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Unable to heartbeat worker");
    } finally {
      setPending(null);
    }
  }

  async function runWorker(slug: string) {
    setPending(`run:${slug}`);
    setMessage(null);
    setError(null);

    try {
      const response = await fetch(`/api/workers/${slug}/run`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ limit: runLimit })
      });
      const payload = (await response.json()) as {
        error?: string;
        worker?: { label: string };
        summary?: { scanned: number; succeeded: number; failed: number };
      };

      if (!response.ok || !payload.summary || !payload.worker) {
        throw new Error(payload.error || "Unable to run worker");
      }

      setMessage(
        `${payload.worker.label} scanned ${payload.summary.scanned} jobs · ${payload.summary.succeeded} succeeded · ${payload.summary.failed} failed.`
      );
      router.refresh();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Unable to run worker");
    } finally {
      setPending(null);
    }
  }

  return (
    <div className="stack small-gap">
      <div className="card-actions">
        <label className="field inline-field">
          <span>Run limit</span>
          <select value={runLimit} onChange={(event) => setRunLimit(Number(event.target.value) as (typeof runLimitOptions)[number])}>
            {runLimitOptions.map((value) => (
              <option key={value} value={value}>
                {value} queued jobs
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="catalog-grid">
        {workers.map((worker) => (
          <article key={worker.slug} className="catalog-card stack small-gap">
            <div className="card-topline">
              <span className={`status status-${worker.effectiveStatus}`}>{getStatusLabel(worker.effectiveStatus)}</span>
              <span className="muted">{worker.enabled ? "enabled" : "disabled"}</span>
            </div>
            <div className="card-heading">
              <div>
                <h3>{worker.label}</h3>
                <p>{worker.resolvedScopeLabel}</p>
              </div>
            </div>
            <div className="stat-row">
              <div>
                <span>Queued jobs</span>
                <strong>{worker.queuedJobsCount}</strong>
              </div>
              <div>
                <span>Last summary</span>
                <strong>{worker.lastSummary || "No recent worker tick"}</strong>
              </div>
            </div>
            <div className="card-actions">
              <button
                type="button"
                className="button button-secondary"
                onClick={() => sendHeartbeat(worker.slug)}
                disabled={Boolean(pending)}
              >
                {pending === `heartbeat:${worker.slug}` ? "Sending..." : "Send heartbeat"}
              </button>
              <button
                type="button"
                className="button button-primary"
                onClick={() => runWorker(worker.slug)}
                disabled={Boolean(pending) || !worker.enabled}
              >
                {pending === `run:${worker.slug}` ? "Running..." : "Run worker"}
              </button>
            </div>
          </article>
        ))}
      </div>

      {error ? <div className="notice notice-error">{error}</div> : null}
      {message ? <div className="notice notice-success">{message}</div> : null}
    </div>
  );
}
