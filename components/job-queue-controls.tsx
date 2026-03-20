"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

type JobQueueControlsProps = {
  organizationSlug?: string;
};

const runLimitOptions = [5, 10, 20] as const;

export function JobQueueControls({ organizationSlug }: JobQueueControlsProps) {
  const router = useRouter();
  const [runLimit, setRunLimit] = useState<(typeof runLimitOptions)[number]>(10);
  const [pending, setPending] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function enqueue(jobType: "reminder_sweep" | "artifact_reconcile" | "identity_provider_audit" | "audit_retention") {
    setPending(jobType);
    setMessage(null);
    setError(null);

    try {
      const response = await fetch("/api/jobs", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ jobType, organizationSlug })
      });
      const payload = (await response.json()) as { error?: string };

      if (!response.ok) {
        throw new Error(payload.error || "Unable to enqueue job");
      }

      setMessage(`${jobType.replaceAll("_", " ")} queued.`);
      router.refresh();
    } catch (jobError) {
      setError(jobError instanceof Error ? jobError.message : "Unable to enqueue job");
    } finally {
      setPending(null);
    }
  }

  async function runQueue() {
    setPending("run");
    setMessage(null);
    setError(null);

    try {
      const response = await fetch("/api/jobs/run", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          limit: runLimit,
          scope: organizationSlug ? "organization" : "all",
          organizationSlug
        })
      });
      const payload = (await response.json()) as {
        error?: string;
        summary?: { scanned: number; succeeded: number; failed: number; scopeLabel: string };
      };

      if (!response.ok || !payload.summary) {
        throw new Error(payload.error || "Unable to run queue");
      }

      setMessage(
        `Ran ${payload.summary.scanned} jobs in ${payload.summary.scopeLabel} · ${payload.summary.succeeded} succeeded · ${payload.summary.failed} failed.`
      );
      router.refresh();
    } catch (runError) {
      setError(runError instanceof Error ? runError.message : "Unable to run queue");
    } finally {
      setPending(null);
    }
  }

  return (
    <div className="stack small-gap">
      <div className="card-actions">
        <label className="field inline-field">
          <span>Run limit</span>
          <select
            value={runLimit}
            onChange={(event) => setRunLimit(Number(event.target.value) as (typeof runLimitOptions)[number])}
          >
            {runLimitOptions.map((value) => (
              <option key={value} value={value}>
                {value} queued jobs
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="card-actions">
        <button type="button" className="button button-secondary" onClick={() => enqueue("reminder_sweep")} disabled={Boolean(pending)}>
          {pending === "reminder_sweep" ? "Queueing..." : "Queue reminder sweep"}
        </button>
        <button type="button" className="button button-secondary" onClick={() => enqueue("artifact_reconcile")} disabled={Boolean(pending)}>
          {pending === "artifact_reconcile" ? "Queueing..." : "Queue artifact reconcile"}
        </button>
        <button type="button" className="button button-secondary" onClick={() => enqueue("identity_provider_audit")} disabled={Boolean(pending)}>
          {pending === "identity_provider_audit" ? "Queueing..." : "Queue identity audit"}
        </button>
        <button type="button" className="button button-secondary" onClick={() => enqueue("audit_retention")} disabled={Boolean(pending)}>
          {pending === "audit_retention" ? "Queueing..." : "Queue audit retention"}
        </button>
        <button type="button" className="button button-primary" onClick={runQueue} disabled={Boolean(pending)}>
          {pending === "run" ? "Running..." : `Run ${organizationSlug ? "workspace" : "queued"} jobs`}
        </button>
      </div>
      {error ? <div className="notice notice-error">{error}</div> : null}
      {message ? <div className="notice notice-success">{message}</div> : null}
    </div>
  );
}
