import Link from "next/link";
import { notFound } from "next/navigation";

import { ReminderSweepForm } from "@/components/reminder-sweep-form";
import { WorkspaceTeamPanel } from "@/components/workspace-team-panel";
import { getPermissionSnapshot, requireOrganizationAccess } from "@/lib/auth";
import {
  formatAssignmentDeadline,
  getAssignmentAlertLabel,
  getAssignmentAlertState,
  getLatestAssignmentReminder,
  getOperationalMetrics,
  getReminderKindLabel,
  getStatusLabel,
  getStatusMetrics,
  getOrganizationWorkspace,
  listOperationalAlerts
} from "@/lib/submissions";
import { listWorkspaceInvites } from "@/lib/workspace-members";

export const dynamic = "force-dynamic";

export default async function WorkspacePage({ params }: { params: { slug: string } }) {
  const user = await requireOrganizationAccess(params.slug);
  const [workspace, invites] = await Promise.all([
    getOrganizationWorkspace(params.slug),
    listWorkspaceInvites(params.slug)
  ]);

  if (!workspace) {
    notFound();
  }

  const metrics = getStatusMetrics(workspace.submissions);
  const operationalMetrics = getOperationalMetrics(workspace.submissions);
  const permissions = getPermissionSnapshot(user, workspace.slug);
  const alerts = listOperationalAlerts(workspace.submissions, 6);

  return (
    <div className="page-shell container section-block">
      <div className="section-header">
        <span className="eyebrow">Organization workspace</span>
        <h2>{workspace.name}</h2>
        <p>
          Track release progress, reviewer assignments, SLA deadlines, reminder state, report publication,
          and team access for this organization.
        </p>
      </div>

      <div className="dashboard-metrics workspace-metrics">
        <article className="feature-card">
          <h3>{metrics.total}</h3>
          <p>Total releases</p>
        </article>
        <article className="feature-card">
          <h3>{metrics.in_review}</h3>
          <p>In review</p>
        </article>
        <article className="feature-card">
          <h3>{metrics.overdue}</h3>
          <p>Releases with missed SLAs</p>
        </article>
        <article className="feature-card">
          <h3>{metrics.published}</h3>
          <p>Public reports</p>
        </article>
      </div>

      <div className="feature-card banner-card">
        <div>
          <h3>Workspace operations</h3>
          <p>
            {workspace.members.length} operators · {invites.filter((invite) => invite.effectiveStatus === "pending").length} pending invites
          </p>
          <p>
            {operationalMetrics.dueSoon} due soon · {operationalMetrics.overdue} overdue · {operationalMetrics.escalated} escalated
          </p>
        </div>
        <div className="stack small-gap">
          {permissions.canRunReminderSweep ? (
            <ReminderSweepForm
              organizationSlug={workspace.slug}
              buttonLabel="Sweep workspace reminders"
              scopeLabel={`${workspace.name} workspace`}
            />
          ) : null}
          <div className="card-actions">
            {user.role === "reviewer" ? (
              <Link href="/dashboard" className="button button-secondary">
                Back to dashboard
              </Link>
            ) : (
              <Link href="/submit" className="button button-secondary">
                Submit another release
              </Link>
            )}
          </div>
        </div>
      </div>

      <WorkspaceTeamPanel
        workspaceSlug={workspace.slug}
        canManageWorkspace={permissions.canManageWorkspace}
        members={workspace.members}
        invites={invites.map((invite) => ({
          id: invite.id,
          email: invite.email,
          name: invite.name,
          title: invite.title,
          note: invite.note,
          status: invite.status,
          effectiveStatus: invite.effectiveStatus,
          invitedByName: invite.invitedBy?.name ?? null,
          createdAt: invite.createdAt.toISOString(),
          expiresAt: invite.expiresAt.toISOString(),
          acceptedAt: invite.acceptedAt?.toISOString() ?? null
        }))}
      />

      {alerts.length > 0 ? (
        <article className="detail-section stack">
          <h2>Active alerts</h2>
          <div className="stack small-gap">
            {alerts.map((alert) => (
              <div key={alert.assignmentId} className="list-card">
                <div className="card-actions">
                  <strong>{alert.releaseName}</strong>
                  <span className={`status status-${alert.state}`}>{getAssignmentAlertLabel(alert.state)}</span>
                </div>
                <span>Reviewer {alert.reviewerName}</span>
                <span>Due {formatAssignmentDeadline(alert.dueAt)}</span>
                {alert.reminder ? (
                  <span>
                    {getReminderKindLabel(alert.reminder.reminderKind)} · {alert.reminder.note}
                  </span>
                ) : null}
                <div className="table-actions">
                  <Link href={`/dashboard/${alert.submissionId}`} className="button button-secondary button-small">
                    Open submission
                  </Link>
                  {alert.state === "escalated" && user.role === "reviewer" ? (
                    <Link href="/dashboard" className="button button-secondary button-small">
                      Reviewer queue
                    </Link>
                  ) : null}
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
              <th>Status</th>
              <th>Report</th>
              <th>Assignments</th>
              <th>SLA</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {workspace.submissions.map((submission) => (
              <tr key={submission.id}>
                <td>
                  <strong>{submission.releaseName}</strong>
                  <div className="muted table-subcopy">{submission.summary}</div>
                </td>
                <td>
                  <span className={`status status-${submission.status}`}>{getStatusLabel(submission.status)}</span>
                </td>
                <td>
                  <span className={`status status-${submission.reportVisibility}`}>
                    {submission.reportVisibility}
                  </span>
                </td>
                <td>
                  {submission.assignments.length > 0
                    ? submission.assignments.map((assignment) => assignment.reviewer.name).join(", ")
                    : "Unassigned"}
                </td>
                <td>
                  {submission.assignments.length > 0 ? (
                    <div className="stack small-gap">
                      {submission.assignments.map((assignment) => {
                        const alertState = getAssignmentAlertState(assignment);
                        const latestReminder = getLatestAssignmentReminder(assignment);

                        return (
                          <div key={assignment.id} className="stack small-gap">
                            <span>
                              {assignment.reviewer.name}: {formatAssignmentDeadline(assignment.dueAt)}
                            </span>
                            <span className={`status status-${alertState}`}>{getAssignmentAlertLabel(alertState)}</span>
                            {latestReminder ? (
                              <span className="muted">
                                {getReminderKindLabel(latestReminder.reminderKind)} · {formatAssignmentDeadline(latestReminder.sentAt ?? latestReminder.createdAt)}
                              </span>
                            ) : null}
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    "—"
                  )}
                </td>
                <td>
                  <div className="table-actions">
                    <Link href={`/dashboard/${submission.id}`} className="button button-secondary button-small">
                      Open
                    </Link>
                    {submission.reportVisibility === "public" ? (
                      <Link href={`/reports/${submission.id}`} className="button button-secondary button-small">
                        Report
                      </Link>
                    ) : null}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
