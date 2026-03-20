import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { ArtifactUploadForm } from "@/components/artifact-upload-form";
import { AuditExportLinks } from "@/components/audit-export-links";
import { ReportPublicationForm } from "@/components/report-publication-form";
import { ReviewActionForm } from "@/components/review-action-form";
import { ReviewerAssignmentForm } from "@/components/reviewer-assignment-form";
import { getPermissionSnapshot, listReviewerUsers, requireUser } from "@/lib/auth";
import { getSubmissionPublishedResourceLink } from "@/lib/submission-publication";
import {
  formatAssignmentDeadline,
  formatFileSize,
  formatSubmissionDate,
  getAssignmentAlertLabel,
  getAssignmentAlertState,
  getLatestAssignmentReminder,
  getReminderKindLabel,
  getStatusLabel,
  getSubmissionById
} from "@/lib/submissions";

export const dynamic = "force-dynamic";

function getEvidenceLabels(releaseType: string) {
  if (releaseType === "skill") {
    return {
      repository: "Skill source",
      data: "Fixtures / example data",
      codeLicense: "Source license",
      dataLicense: "Fixtures license"
    };
  }

  if (releaseType === "dataset") {
    return {
      repository: "Pipeline code",
      data: "Source data / recipe",
      codeLicense: "Code license",
      dataLicense: "Data license"
    };
  }

  return {
    repository: "Training code",
    data: "Training data",
    codeLicense: "Code license",
    dataLicense: "Data license"
  };
}

export default async function SubmissionDetailPage({ params }: { params: { id: string } }) {
  const user = await requireUser();
  const submission = await getSubmissionById(params.id);

  if (!submission) {
    notFound();
  }

  const permissions = getPermissionSnapshot(user, submission.organization.slug);

  if (!permissions.canReadSubmission) {
    redirect("/access-denied");
  }

  const evidenceLabels = getEvidenceLabels(submission.releaseType);
  const publishedResource = getSubmissionPublishedResourceLink(submission);
  const reviewers = permissions.canAssignReviewers ? await listReviewerUsers() : [];
  const reminderActivity = submission.assignments
    .flatMap((assignment) =>
      assignment.reminders.map((reminder) => ({
        assignment,
        reminder
      }))
    )
    .sort(
      (left, right) =>
        (right.reminder.sentAt ?? right.reminder.createdAt).getTime() -
        (left.reminder.sentAt ?? left.reminder.createdAt).getTime()
    );

  return (
    <div className="page-shell container detail-page">
      <section className="detail-hero">
        <div>
          <span className="eyebrow">Submission record</span>
          <h1>{submission.releaseName}</h1>
          <p>{submission.summary}</p>
          <div className="chip-row">
            <span className="pill">{submission.organization.name}</span>
            <span className="pill pill-subtle capitalize">{submission.releaseType}</span>
            <span className={`status status-${submission.status}`}>{getStatusLabel(submission.status)}</span>
            <span className={`status status-${submission.reportVisibility}`}>{submission.reportVisibility}</span>
          </div>
          <div className="hero-actions">
            <Link href={`/workspaces/${submission.organization.slug}`} className="button button-secondary">
              Open workspace
            </Link>
            {permissions.canManageReview ? (
              <Link href="/dashboard" className="button button-secondary">
                Back to queue
              </Link>
            ) : null}
            {publishedResource ? (
              <Link href={publishedResource.href} className="button button-secondary">
                Open published resource
              </Link>
            ) : null}
            {submission.reportVisibility === "public" ? (
              <Link href={`/reports/${submission.id}`} className="button button-secondary">
                Open public report
              </Link>
            ) : null}
          </div>
        </div>

        <aside className="detail-sidebar">
          <div className="score-panel">
            <span>Queue ID</span>
            <strong>{submission.id.slice(0, 8)}</strong>
            <small>Submitted {formatSubmissionDate(submission.createdAt)}</small>
          </div>
          <div className="stat-row compact">
            <div>
              <span>Submitter</span>
              <strong>{submission.submitterName}</strong>
            </div>
            <div>
              <span>Email</span>
              <strong>{submission.contactEmail}</strong>
            </div>
            <div>
              <span>Catalog</span>
              <strong>{publishedResource?.publishedAt ? formatSubmissionDate(publishedResource.publishedAt) : "Not yet"}</strong>
            </div>
          </div>
        </aside>
      </section>

      <section className="detail-layout">
        <div className="detail-main stack">
          <article className="detail-section">
            <h2>Release evidence</h2>
            <div className="list-grid">
              <div className="list-card">
                <strong>{evidenceLabels.repository}</strong>
                <Link href={submission.repositoryUrl} target="_blank">
                  {submission.repositoryUrl}
                </Link>
              </div>
              <div className="list-card">
                <strong>{evidenceLabels.data}</strong>
                <Link href={submission.dataUrl} target="_blank">
                  {submission.dataUrl}
                </Link>
              </div>
              {submission.weightsUrl ? (
                <div className="list-card">
                  <strong>Weights</strong>
                  <Link href={submission.weightsUrl} target="_blank">
                    {submission.weightsUrl}
                  </Link>
                </div>
              ) : null}
            </div>
          </article>

          <article className="detail-section">
            <h2>Licenses and reproducibility</h2>
            <div className="list-grid">
              <div className="list-card">
                <strong>{evidenceLabels.codeLicense}</strong>
                <span>{submission.licenseCode}</span>
              </div>
              <div className="list-card">
                <strong>{evidenceLabels.dataLicense}</strong>
                <span>{submission.licenseData}</span>
              </div>
              {submission.licenseWeights ? (
                <div className="list-card">
                  <strong>Weights license</strong>
                  <span>{submission.licenseWeights}</span>
                </div>
              ) : null}
            </div>
            <div className="timeline-card">
              <strong>Reproducibility notes</strong>
              <p>{submission.reproducibilityNotes}</p>
            </div>
            {submission.evidenceNotes ? (
              <div className="timeline-card">
                <strong>Reviewer context</strong>
                <p>{submission.evidenceNotes}</p>
              </div>
            ) : null}
            {publishedResource ? (
              <div className="timeline-card">
                <strong>Catalog publication</strong>
                <p>
                  Live at <Link href={publishedResource.href}>{publishedResource.href}</Link> as version {publishedResource.version}.
                </p>
              </div>
            ) : null}
          </article>
        </div>

        <aside className="detail-aside stack">
          <AuditExportLinks
            hrefBase={`/api/submissions/${submission.id}/export`}
            title="Export submission audit"
            description="Download the current internal review record as JSON, Markdown, tar bundle, or checksum manifest, even before public publication."
          />
          {permissions.canManageReview ? (
            <ReviewActionForm submissionId={submission.id} currentStatus={submission.status} />
          ) : null}
          {permissions.canAssignReviewers ? (
            <ReviewerAssignmentForm submissionId={submission.id} reviewers={reviewers} />
          ) : null}
          {permissions.canPublishReports ? (
            <ReportPublicationForm submissionId={submission.id} currentVisibility={submission.reportVisibility} />
          ) : null}
          {permissions.canUploadArtifacts ? <ArtifactUploadForm submissionId={submission.id} /> : null}

          <article className="detail-section">
            <h2>Assigned reviewers</h2>
            <div className="stack small-gap">
              {submission.assignments.length > 0 ? (
                submission.assignments.map((assignment) => {
                  const alertState = getAssignmentAlertState(assignment);
                  const latestReminder = getLatestAssignmentReminder(assignment);

                  return (
                    <div key={assignment.id} className="list-card">
                      <div className="card-actions">
                        <strong>{assignment.reviewer.name}</strong>
                        <span className={`status status-${alertState}`}>
                          {getAssignmentAlertLabel(alertState)}
                        </span>
                      </div>
                      <span>{assignment.reviewer.email}</span>
                      <span>
                        Assigned by {assignment.assignedBy.name} · due {formatAssignmentDeadline(assignment.dueAt)}
                      </span>
                      {latestReminder ? (
                        <span>
                          {getReminderKindLabel(latestReminder.reminderKind)} · {formatAssignmentDeadline(latestReminder.sentAt ?? latestReminder.createdAt)}
                        </span>
                      ) : null}
                    </div>
                  );
                })
              ) : (
                <div className="list-card">
                  <strong>No reviewer assigned yet</strong>
                  <span>Use the assignment form to route this submission.</span>
                </div>
              )}
            </div>
          </article>

          <article className="detail-section">
            <h2>Artifacts</h2>
            <div className="stack small-gap">
              {submission.artifacts.map((artifact) => (
                <div key={artifact.id} className="list-card">
                  <div className="card-actions">
                    <strong>{artifact.label}</strong>
                    <span className="status capitalize">{artifact.artifactType}</span>
                  </div>
                  <Link href={artifact.url} target={artifact.storagePath ? undefined : "_blank"}>
                    {artifact.fileName || artifact.url}
                  </Link>
                  {artifact.fileName || artifact.sizeBytes || artifact.uploadedBy || artifact.checksumSha256 ? (
                    <span>
                      {[
                        artifact.fileName,
                        formatFileSize(artifact.sizeBytes),
                        artifact.uploadedBy?.name,
                        artifact.checksumSha256 ? `sha256 ${artifact.checksumSha256.slice(0, 12)}…` : null
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  ) : null}
                </div>
              ))}
            </div>
          </article>

          {reminderActivity.length > 0 ? (
            <article className="detail-section">
              <h2>Reminder activity</h2>
              <div className="stack small-gap">
                {reminderActivity.map(({ assignment, reminder }) => (
                  <div key={reminder.id} className="timeline-card">
                    <strong>{getReminderKindLabel(reminder.reminderKind)}</strong>
                    <span className="muted">
                      {assignment.reviewer.name} · {formatAssignmentDeadline(reminder.sentAt ?? reminder.createdAt)}
                    </span>
                    <p>{reminder.note}</p>
                  </div>
                ))}
              </div>
            </article>
          ) : null}

          <article className="detail-section">
            <h2>Review timeline</h2>
            <div className="stack small-gap">
              {submission.reviewEvents.map((event) => (
                <div key={event.id} className="timeline-card">
                  <strong>{getStatusLabel(event.eventType)}</strong>
                  <span className="muted">
                    {event.actor} · {formatSubmissionDate(event.createdAt)}
                  </span>
                  <p>{event.note}</p>
                </div>
              ))}
            </div>
          </article>
        </aside>
      </section>
    </div>
  );
}
