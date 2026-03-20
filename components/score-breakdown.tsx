import { AuditDimension } from "@/lib/types";

interface ScoreBreakdownProps {
  audit: AuditDimension[];
}

export function ScoreBreakdown({ audit }: ScoreBreakdownProps) {
  return (
    <div className="audit-grid">
      {audit.map((item) => (
        <article key={item.key} className="audit-card">
          <div className="card-topline">
            <span className="pill pill-subtle">{item.label}</span>
            <span className={`status status-${item.status}`}>{item.status}</span>
          </div>
          <strong>{item.score}/100</strong>
          <p>{item.detail}</p>
          <small>{item.evidence}</small>
        </article>
      ))}
    </div>
  );
}
