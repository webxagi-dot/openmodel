import { ReportCard } from "@/components/report-card";
import { SectionHeader } from "@/components/section-header";
import { getReportStats, listPublishedReports } from "@/lib/reports";

export const revalidate = 300;

export default async function ReportsPage() {
  const reports = await listPublishedReports();
  const stats = getReportStats(reports);

  return (
    <div className="page-shell container section-block">
      <SectionHeader
        eyebrow="Audit reports"
        title="Public trust records for open model releases"
        description="This is the product surface that turns internal review work into community-facing trust: every report captures evidence, licensing, reproducibility, and review history."
      />

      <div className="dashboard-metrics report-metrics">
        <article className="feature-card">
          <h3>{stats.total}</h3>
          <p>Published reports</p>
        </article>
        <article className="feature-card">
          <h3>{stats.approved}</h3>
          <p>Approved</p>
        </article>
        <article className="feature-card">
          <h3>{stats.inReview}</h3>
          <p>In review</p>
        </article>
        <article className="feature-card">
          <h3>{stats.changesRequested}</h3>
          <p>Changes requested</p>
        </article>
      </div>

      <div className="catalog-grid">
        {reports.map((report) => (
          <ReportCard key={report.id} report={report} />
        ))}
      </div>
    </div>
  );
}
