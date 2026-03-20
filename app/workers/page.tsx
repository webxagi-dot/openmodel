import Link from "next/link";

import { WorkerControlPanel } from "@/components/worker-control-panel";
import { requireReviewer } from "@/lib/auth";
import { formatSubmissionDate } from "@/lib/submissions";
import { getWorkerStatusLabel, listWorkers } from "@/lib/workers";

export const dynamic = "force-dynamic";

export default async function WorkersPage() {
  await requireReviewer();
  const workers = await listWorkers();

  const enabled = workers.filter((worker) => worker.enabled).length;
  const running = workers.filter((worker) => worker.effectiveStatus === "running").length;
  const offline = workers.filter((worker) => worker.effectiveStatus === "offline").length;
  const queued = workers.reduce((total, worker) => total + worker.queuedJobsCount, 0);

  return (
    <div className="page-shell container section-block">
      <div className="section-header">
        <span className="eyebrow">Workers</span>
        <h2>Operate local queue workers</h2>
        <p>Heartbeat workers, run scoped queue ticks, and inspect which local execution lanes are healthy enough to drain backlog.</p>
      </div>

      <div className="dashboard-metrics workspace-metrics">
        <article className="feature-card">
          <h3>{workers.length}</h3>
          <p>Total workers</p>
        </article>
        <article className="feature-card">
          <h3>{enabled}</h3>
          <p>Enabled</p>
        </article>
        <article className="feature-card">
          <h3>{running}</h3>
          <p>Running</p>
        </article>
        <article className="feature-card">
          <h3>{offline}</h3>
          <p>Offline</p>
        </article>
      </div>

      <article className="feature-card banner-card">
        <div>
          <h3>{queued} queued jobs currently visible to workers</h3>
          <p>Workers can drain their scoped queue directly from this page, while the full queue audit remains available in jobs.</p>
        </div>
        <Link href="/jobs" className="button button-secondary">
          Open jobs console
        </Link>
      </article>

      <article className="detail-section stack">
        <h2>Worker controls</h2>
        <WorkerControlPanel
          workers={workers.map((worker) => ({
            slug: worker.slug,
            label: worker.label,
            enabled: worker.enabled,
            effectiveStatus: worker.effectiveStatus,
            queuedJobsCount: worker.queuedJobsCount,
            resolvedScopeLabel: worker.resolvedScopeLabel,
            lastSummary: worker.lastSummary
          }))}
        />
      </article>

      <div className="table-shell">
        <table className="benchmark-table">
          <thead>
            <tr>
              <th>Worker</th>
              <th>Status</th>
              <th>Scope</th>
              <th>Queued</th>
              <th>Last heartbeat</th>
              <th>Last run</th>
              <th>Summary / error</th>
            </tr>
          </thead>
          <tbody>
            {workers.map((worker) => (
              <tr key={worker.id}>
                <td>
                  <strong>{worker.label}</strong>
                  <p className="table-subcopy">{worker.slug}</p>
                </td>
                <td>
                  <span className={`status status-${worker.effectiveStatus}`}>{getWorkerStatusLabel(worker.effectiveStatus)}</span>
                </td>
                <td>{worker.resolvedScopeLabel}</td>
                <td>{worker.queuedJobsCount}</td>
                <td>{worker.lastHeartbeatAt ? formatSubmissionDate(worker.lastHeartbeatAt) : "Never"}</td>
                <td>{worker.lastRunAt ? formatSubmissionDate(worker.lastRunAt) : "Never"}</td>
                <td>{worker.lastError || worker.lastSummary || "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
