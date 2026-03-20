import Link from "next/link";

import { getReportAuditScore, getReportSummary, type ReportRecord } from "@/lib/reports";
import { formatSubmissionDate } from "@/lib/submissions";

interface ReportCardProps {
  report: ReportRecord;
}

export function ReportCard({ report }: ReportCardProps) {
  const score = getReportAuditScore(report);

  return (
    <article className="catalog-card">
      <div className="card-topline">
        <span className={`status status-${report.status}`}>{report.status.replaceAll("_", " ")}</span>
        <span className="muted">Updated {formatSubmissionDate(report.updatedAt)}</span>
      </div>

      <div className="card-heading">
        <div>
          <h3>{report.releaseName}</h3>
          <p>{getReportSummary(report)}</p>
        </div>
        <div className="score-chip">
          <strong>{score}</strong>
          <span>Audit score</span>
        </div>
      </div>

      <p className="card-summary">{report.summary}</p>

      <div className="stat-row">
        <div>
          <span>Artifacts</span>
          <strong>{report.artifacts.length}</strong>
        </div>
        <div>
          <span>Review events</span>
          <strong>{report.reviewEvents.length}</strong>
        </div>
        <div>
          <span>Type</span>
          <strong className="capitalize">{report.releaseType}</strong>
        </div>
      </div>

      <div className="card-actions">
        <Link href={`/reports/${report.id}`} className="button button-primary">
          View report
        </Link>
        <span className="muted">Public trust record</span>
      </div>
    </article>
  );
}
