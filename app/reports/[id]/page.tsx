import Link from "next/link";
import { notFound } from "next/navigation";

import { AuditExportLinks } from "@/components/audit-export-links";
import { ScoreBreakdown } from "@/components/score-breakdown";
import { getSubmissionPublishedResourceLink } from "@/lib/submission-publication";
import {
  getPublishedReportById,
  getReportAuditDimensions,
  getReportAuditScore,
  getReportHeadline,
  listPublishedReports
} from "@/lib/reports";
import { formatSubmissionDate, getStatusLabel } from "@/lib/submissions";

export const revalidate = 300;

export async function generateStaticParams() {
  const reports = await listPublishedReports();

  return reports.map((report) => ({ id: report.id }));
}

function getEvidenceLabels(releaseType: string) {
  if (releaseType === "skill") {
    return {
      repository: "Skill source",
      data: "Fixtures / example data",
      codeLicense: "Source",
      dataLicense: "Fixtures"
    };
  }

  if (releaseType === "dataset") {
    return {
      repository: "Pipeline code",
      data: "Source data / recipe",
      codeLicense: "Code",
      dataLicense: "Data"
    };
  }

  return {
    repository: "Training code",
    data: "Training data",
    codeLicense: "Code",
    dataLicense: "Data"
  };
}

export default async function ReportDetailPage({ params }: { params: { id: string } }) {
  const report = await getPublishedReportById(params.id);

  if (!report) {
    notFound();
  }

  const audit = getReportAuditDimensions(report);
  const score = getReportAuditScore(report);
  const evidenceLabels = getEvidenceLabels(report.releaseType);
  const publishedResource = getSubmissionPublishedResourceLink(report);

  return (
    <div className="page-shell container detail-page">
      <section className="detail-hero">
        <div>
          <span className="eyebrow">Public audit report</span>
          <h1>{report.releaseName}</h1>
          <p>{getReportHeadline(report)}</p>
          <div className="chip-row">
            <span className={`status status-${report.status}`}>{getStatusLabel(report.status)}</span>
            <span className="pill">{report.organization.name}</span>
            <span className="pill pill-subtle capitalize">{report.releaseType}</span>
          </div>
          {publishedResource ? (
            <div className="hero-actions">
              <Link href={publishedResource.href} className="button button-secondary">
                Open published resource
              </Link>
            </div>
          ) : null}
        </div>

        <aside className="detail-sidebar">
          <div className="score-panel">
            <span>Audit score</span>
            <strong>{score}</strong>
            <small>Updated {formatSubmissionDate(report.updatedAt)}</small>
          </div>
          <div className="stat-row compact">
            <div>
              <span>Artifacts</span>
              <strong>{report.artifacts.length}</strong>
            </div>
            <div>
              <span>Review events</span>
              <strong>{report.reviewEvents.length}</strong>
            </div>
            <div>
              <span>Submitter</span>
              <strong>{report.submitterName}</strong>
            </div>
          </div>
        </aside>
      </section>

      <section className="detail-layout">
        <div className="detail-main stack">
          <article className="detail-section">
            <h2>Audit breakdown</h2>
            <p>
              Report dimensions are derived from public evidence, separated licensing, and the reviewer timeline.
            </p>
            <ScoreBreakdown audit={audit} />
          </article>

          <article className="detail-section">
            <h2>Release links</h2>
            <div className="list-grid">
              <div className="list-card">
                <strong>{evidenceLabels.repository}</strong>
                <Link href={report.repositoryUrl} target="_blank">
                  {report.repositoryUrl}
                </Link>
              </div>
              <div className="list-card">
                <strong>{evidenceLabels.data}</strong>
                <Link href={report.dataUrl} target="_blank">
                  {report.dataUrl}
                </Link>
              </div>
              {report.weightsUrl ? (
                <div className="list-card">
                  <strong>Weights</strong>
                  <Link href={report.weightsUrl} target="_blank">
                    {report.weightsUrl}
                  </Link>
                </div>
              ) : null}
            </div>
            {publishedResource ? (
              <div className="timeline-card">
                <strong>Catalog publication</strong>
                <p>
                  This approved release is live at <Link href={publishedResource.href}>{publishedResource.href}</Link> as version {publishedResource.version}.
                </p>
              </div>
            ) : null}
          </article>

          <article className="detail-section">
            <h2>Review timeline</h2>
            <div className="stack small-gap">
              {report.reviewEvents.map((event) => (
                <div key={event.id} className="timeline-card">
                  <strong>{getStatusLabel(event.eventType)}</strong>
                  <span className="muted">{event.actor} · {formatSubmissionDate(event.createdAt)}</span>
                  <p>{event.note}</p>
                </div>
              ))}
            </div>
          </article>
        </div>

        <aside className="detail-aside stack">
          <AuditExportLinks hrefBase={`/api/reports/${report.id}/export`} title="Export report" />
          <article className="detail-section">
            <h2>Licensing</h2>
            <div className="stack small-gap">
              <div className="list-card">
                <strong>{evidenceLabels.codeLicense}</strong>
                <span>{report.licenseCode}</span>
              </div>
              <div className="list-card">
                <strong>{evidenceLabels.dataLicense}</strong>
                <span>{report.licenseData}</span>
              </div>
              {report.licenseWeights ? (
                <div className="list-card">
                  <strong>Weights</strong>
                  <span>{report.licenseWeights}</span>
                </div>
              ) : null}
            </div>
          </article>

          <article className="detail-section">
            <h2>Artifacts</h2>
            <div className="stack small-gap">
              {report.artifacts.map((artifact) => (
                <div key={artifact.id} className="list-card">
                  <strong>{artifact.label}</strong>
                  <span className="capitalize">{artifact.artifactType}</span>
                  <Link href={artifact.url} target="_blank">
                    {artifact.url}
                  </Link>
                  {artifact.checksumSha256 ? <span>{`sha256 ${artifact.checksumSha256}`}</span> : null}
                </div>
              ))}
            </div>
          </article>

          <article className="detail-section">
            <h2>Reproducibility notes</h2>
            <div className="timeline-card">
              <p>{report.reproducibilityNotes}</p>
            </div>
          </article>
        </aside>
      </section>
    </div>
  );
}
