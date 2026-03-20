import Link from "next/link";

import { ReminderSweepForm } from "@/components/reminder-sweep-form";
import { requireReviewer } from "@/lib/auth";
import {
  formatAssignmentDeadline,
  formatSubmissionDate,
  getAssignmentAlertLabel,
  getAssignmentAlertState,
  getOperationalMetrics,
  getStatusLabel,
  getSubmissionStats,
  listOperationalAlerts,
  listSubmissions
} from "@/lib/submissions";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  await requireReviewer();

  const [stats, submissions] = await Promise.all([getSubmissionStats(), listSubmissions()]);
  const operationalMetrics = getOperationalMetrics(submissions);
  const alerts = listOperationalAlerts(submissions, 6);
  const published = submissions.filter((submission) => submission.reportVisibility === "public").length;

  return (
    <div className="page-shell container section-block">
      <div className="section-header">
        <span className="eyebrow">Reviewer dashboard</span>
        <h2>Operate the openness review queue</h2>
        <p>
          Reviewers now work inside protected sessions, assign SLAs, publish public trust reports,
          and run reminder sweeps when deadlines are approaching or breached.
        </p>
      </div>

      <div className="dashboard-metrics workspace-metrics">
        <article className="feature-card">
          <h3>{stats.total}</h3>
          <p>Total submissions</p>
        </article>
        <article className="feature-card">
          <h3>{stats.inReview}</h3>
          <p>In review</p>
        </article>
        <article className="feature-card">
          <h3>{operationalMetrics.escalated}</h3>
          <p>Escalated assignments</p>
        </article>
        <article className="feature-card">
          <h3>{published}</h3>
          <p>Public reports</p>
        </article>
      </div>

      <div className="feature-card banner-card">
        <div>
          <h3>Operational reminders</h3>
          <p>
            {operationalMetrics.dueSoon} due soon · {operationalMetrics.overdue} overdue · {operationalMetrics.escalated} escalated
          </p>
        </div>
        <ReminderSweepForm scopeLabel="the reviewer queue" />
      </div>

      {alerts.length > 0 ? (
        <article className="detail-section stack">
          <h2>Attention queue</h2>
          <div className="stack small-gap">
            {alerts.map((alert) => (
              <div key={alert.assignmentId} className="list-card">
                <div className="card-actions">
                  <strong>{alert.releaseName}</strong>
                  <span className={`status status-${alert.state}`}>{getAssignmentAlertLabel(alert.state)}</span>
                </div>
                <span>{alert.organizationName}</span>
                <span>
                  Reviewer {alert.reviewerName} · due {formatAssignmentDeadline(alert.dueAt)}
                </span>
                {alert.reminder ? (
                  <span>
                    {alert.reminder.note} · {formatAssignmentDeadline(alert.reminder.sentAt ?? alert.reminder.createdAt)}
                  </span>
                ) : null}
                <div className="table-actions">
                  <Link href={`/dashboard/${alert.submissionId}`} className="button button-secondary button-small">
                    Open submission
                  </Link>
                  <Link href={`/workspaces/${alert.organizationSlug}`} className="button button-secondary button-small">
                    Workspace
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </article>
      ) : null}

      <div className="table-shell">
        <table className="benchmark-table">
          <thead>
            <tr>
              <th>Release</th>
              <th>Organization</th>
              <th>Status</th>
              <th>Alerts</th>
              <th>Assignments</th>
              <th>Report</th>
              <th>Updated</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {submissions.map((submission) => {
              const activeAlertStates = Array.from(
                new Set(
                  submission.assignments
                    .map((assignment) => getAssignmentAlertState(assignment))
                    .filter((state) => state !== "healthy" && state !== "completed")
                )
              );

              return (
                <tr key={submission.id}>
                  <td>
                    <strong>{submission.releaseName}</strong>
                    <div className="muted table-subcopy">{submission.summary}</div>
                  </td>
                  <td>{submission.organization.name}</td>
                  <td>
                    <span className={`status status-${submission.status}`}>
                      {getStatusLabel(submission.status)}
                    </span>
                  </td>
                  <td>
                    {activeAlertStates.length > 0 ? (
                      <div className="stack small-gap">
                        {activeAlertStates.map((state) => (
                          <span key={state} className={`status status-${state}`}>
                            {getAssignmentAlertLabel(state)}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <span className="muted">Healthy</span>
                    )}
                  </td>
                  <td>
                    {submission.assignments.length > 0
                      ? submission.assignments.map((assignment) => assignment.reviewer.name).join(", ")
                      : "Unassigned"}
                  </td>
                  <td>
                    <span className={`status status-${submission.reportVisibility}`}>
                      {submission.reportVisibility}
                    </span>
                  </td>
                  <td>{formatSubmissionDate(submission.updatedAt)}</td>
                  <td>
                    <div className="table-actions">
                      <Link href={`/dashboard/${submission.id}`} className="button button-secondary button-small">
                        Open
                      </Link>
                      <Link href={`/workspaces/${submission.organization.slug}`} className="button button-secondary button-small">
                        Workspace
                      </Link>
                      {submission.reportVisibility === "public" ? (
                        <Link href={`/reports/${submission.id}`} className="button button-secondary button-small">
                          Report
                        </Link>
                      ) : null}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
