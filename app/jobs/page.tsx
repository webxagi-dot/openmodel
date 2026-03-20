import { JobQueueControls } from "@/components/job-queue-controls";
import { requireReviewer } from "@/lib/auth";
import {
  getBackgroundJobStatusLabel,
  getBackgroundJobTypeLabel,
  listBackgroundJobs
} from "@/lib/jobs";
import { formatSubmissionDate } from "@/lib/submissions";

export const dynamic = "force-dynamic";

export default async function JobsPage() {
  await requireReviewer();
  const jobs = await listBackgroundJobs();

  const queued = jobs.filter((job) => job.status === "queued").length;
  const retrying = jobs.filter((job) => job.status === "queued" && job.attempts > 0 && Boolean(job.lastError)).length;
  const running = jobs.filter((job) => job.status === "running").length;
  const failed = jobs.filter((job) => job.status === "failed").length;

  return (
    <div className="page-shell container section-block">
      <div className="section-header">
        <span className="eyebrow">Background jobs</span>
        <h2>Operate the local task queue</h2>
        <p>Queue reminder sweeps, artifact reconciliations, identity audits, and audit retention runs, then execute workers locally.</p>
      </div>

      <div className="dashboard-metrics workspace-metrics">
        <article className="feature-card">
          <h3>{jobs.length}</h3>
          <p>Total jobs</p>
        </article>
        <article className="feature-card">
          <h3>{queued}</h3>
          <p>Queued</p>
        </article>
        <article className="feature-card">
          <h3>{retrying}</h3>
          <p>Pending retry</p>
        </article>
        <article className="feature-card">
          <h3>{running}</h3>
          <p>Running</p>
        </article>
        <article className="feature-card">
          <h3>{failed}</h3>
          <p>Failed</p>
        </article>
      </div>

      <article className="detail-section stack">
        <h2>Queue controls</h2>
        <JobQueueControls />
      </article>

      <div className="table-shell">
        <table className="benchmark-table">
          <thead>
            <tr>
              <th>Type</th>
              <th>Status</th>
              <th>Scope</th>
              <th>Created by</th>
              <th>Attempts</th>
              <th>Next run</th>
              <th>Summary / Error</th>
              <th>Updated</th>
            </tr>
          </thead>
          <tbody>
            {jobs.map((job) => (
              <tr key={job.id}>
                <td>{getBackgroundJobTypeLabel(job.jobType)}</td>
                <td>
                  <span className={`status status-${job.status}`}>{getBackgroundJobStatusLabel(job.status)}</span>
                </td>
                <td>{job.scopeLabel || job.organization?.name || "Global"}</td>
                <td>{job.createdBy?.name || "System"}</td>
                <td>{job.attempts}</td>
                <td>{job.status === "queued" ? formatSubmissionDate(job.scheduledAt) : "—"}</td>
                <td>{job.resultSummary || job.lastError || "—"}</td>
                <td>{formatSubmissionDate(job.updatedAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
