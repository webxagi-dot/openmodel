import Link from "next/link";

import { SectionHeader } from "@/components/section-header";
import { countAuditEvents, getAuditEventSummary, listAuditEvents, parseAuditMetadata } from "@/lib/audit";
import { requireReviewer } from "@/lib/auth";
import { formatSubmissionDate } from "@/lib/submissions";

export const dynamic = "force-dynamic";

const categories = ["auth", "submission", "ops", "community"] as const;
const pageSizeOptions = [25, 50, 100] as const;

function parsePositiveInt(value: string | undefined, fallback: number, max: number) {
  const parsed = Number(value);

  if (!Number.isFinite(parsed)) {
    return fallback;
  }

  return Math.max(1, Math.min(max, Math.floor(parsed)));
}

function buildAuditHref(input: {
  category?: string;
  action?: string;
  requestId?: string;
  page?: number;
  pageSize?: number;
} = {}) {
  const params = new URLSearchParams();

  if (input.category) {
    params.set("category", input.category);
  }

  if (input.action) {
    params.set("action", input.action);
  }

  if (input.requestId) {
    params.set("requestId", input.requestId);
  }

  if (input.page && input.page > 1) {
    params.set("page", String(input.page));
  }

  if (input.pageSize && input.pageSize !== 50) {
    params.set("pageSize", String(input.pageSize));
  }

  const query = params.toString();
  return query ? `/audit?${query}` : "/audit";
}

function buildAuditExportHref(input: {
  format: "json" | "markdown" | "ndjson" | "manifest" | "bundle";
  category?: string;
  action?: string;
  requestId?: string;
}): string {
  const params = new URLSearchParams({
    format: input.format,
    limit: "500"
  });

  if (input.category) {
    params.set("category", input.category);
  }

  if (input.action) {
    params.set("action", input.action);
  }

  if (input.requestId) {
    params.set("requestId", input.requestId);
  }

  return `/api/audit/export?${params.toString()}`;
}

function getMetadataPreview(metadataJson?: string | null) {
  const metadata = parseAuditMetadata(metadataJson);

  if (!metadata) {
    return null;
  }

  return Object.entries(metadata)
    .slice(0, 3)
    .map(([key, value]) => `${key}: ${String(value)}`)
    .join(" · ");
}

export default async function AuditPage({
  searchParams
}: {
  searchParams: {
    category?: string;
    action?: string;
    requestId?: string;
    page?: string;
    pageSize?: string;
  };
}) {
  await requireReviewer();

  const category = searchParams.category?.trim() || undefined;
  const action = searchParams.action?.trim() || undefined;
  const requestId = searchParams.requestId?.trim() || undefined;
  const page = parsePositiveInt(searchParams.page, 1, 10000);
  const pageSize = parsePositiveInt(searchParams.pageSize, 50, 100);
  const skip = (page - 1) * pageSize;

  const [summary, total, events] = await Promise.all([
    getAuditEventSummary(24),
    countAuditEvents({ category, action, requestId }),
    listAuditEvents({
      limit: pageSize,
      skip,
      category,
      action,
      requestId,
      maxLimit: 100
    })
  ]);
  const pageCount = Math.max(1, Math.ceil(total / pageSize));

  return (
    <div className="page-shell container section-block">
      <SectionHeader
        eyebrow="Audit"
        title="Operational audit trail"
        description="Track authentication, review, deployment, and community actions from a single reviewer-visible ledger."
      />

      <div className="dashboard-metrics workspace-metrics">
        <article className="feature-card">
          <h3>{summary.total}</h3>
          <p>Last {summary.windowHours}h events</p>
        </article>
        <article className="feature-card">
          <h3>{summary.auth}</h3>
          <p>Auth events</p>
        </article>
        <article className="feature-card">
          <h3>{summary.submissions}</h3>
          <p>Submission events</p>
        </article>
        <article className="feature-card">
          <h3>{summary.ops + summary.community}</h3>
          <p>Ops + community</p>
        </article>
      </div>

      <article className="detail-section stack">
        <div className="card-actions">
          <Link href={buildAuditHref({ pageSize })} className={`button ${!category && !action && !requestId ? "button-primary" : "button-secondary"}`}>
            All
          </Link>
          {categories.map((item) => (
            <Link
              key={item}
              href={buildAuditHref({ category: item, pageSize })}
              className={`button ${category === item ? "button-primary" : "button-secondary"}`}
            >
              {item}
            </Link>
          ))}
          <Link href="/api/audit" className="button button-secondary">
            Audit API
          </Link>
        </div>
        {action ? <div className="notice notice-info">Filtered by action: {action}</div> : null}
        {requestId ? <div className="notice notice-info">Filtered by request ID: {requestId}</div> : null}
      </article>

      <article className="detail-section stack small-gap">
        <h2>Export audit trail</h2>
        <p>Download the current filtered audit view as JSON, Markdown handoff, NDJSON replay lines, a portable tar bundle, or a checksum manifest.</p>
        <div className="card-actions">
          <Link href={buildAuditExportHref({ format: "json", category, action, requestId })} className="button button-secondary button-small">
            Export JSON
          </Link>
          <Link href={buildAuditExportHref({ format: "markdown", category, action, requestId })} className="button button-secondary button-small">
            Export Markdown
          </Link>
          <Link href={buildAuditExportHref({ format: "ndjson", category, action, requestId })} className="button button-secondary button-small">
            Export NDJSON
          </Link>
          <Link href={buildAuditExportHref({ format: "bundle", category, action, requestId })} className="button button-secondary button-small">
            Export Bundle
          </Link>
          <Link href={buildAuditExportHref({ format: "manifest", category, action, requestId })} className="button button-secondary button-small">
            Export Manifest
          </Link>
        </div>
      </article>

      <article className="detail-section stack small-gap">
        <div className="card-actions">
          <span className="muted">
            Showing {events.length === 0 ? 0 : skip + 1}-{Math.min(skip + events.length, total)} of {total} matching events
          </span>
          {pageSizeOptions.map((option) => (
            <Link
              key={option}
              href={buildAuditHref({ category, action, requestId, page: 1, pageSize: option })}
              className={`button button-small ${pageSize === option ? "button-primary" : "button-secondary"}`}
            >
              {option} / page
            </Link>
          ))}
        </div>
        <div className="card-actions">
          <Link
            href={buildAuditHref({ category, action, requestId, page: Math.max(1, page - 1), pageSize })}
            className={`button button-secondary button-small ${page <= 1 ? "button-disabled" : ""}`}
            aria-disabled={page <= 1}
          >
            Previous
          </Link>
          <span className="muted">
            Page {page} of {pageCount}
          </span>
          <Link
            href={buildAuditHref({ category, action, requestId, page: Math.min(pageCount, page + 1), pageSize })}
            className={`button button-secondary button-small ${page >= pageCount ? "button-disabled" : ""}`}
            aria-disabled={page >= pageCount}
          >
            Next
          </Link>
        </div>
      </article>

      <div className="table-shell">
        <table className="benchmark-table">
          <thead>
            <tr>
              <th>When</th>
              <th>Category</th>
              <th>Action</th>
              <th>Actor</th>
              <th>Organization</th>
              <th>Target</th>
              <th>Summary</th>
            </tr>
          </thead>
          <tbody>
            {events.map((event) => {
              const metadataPreview = getMetadataPreview(event.metadataJson);

              return (
                <tr key={event.id}>
                  <td>{formatSubmissionDate(event.createdAt)}</td>
                  <td>
                    <span className="pill pill-subtle capitalize">{event.category}</span>
                  </td>
                  <td>
                    <Link href={buildAuditHref({ action: event.action, pageSize })}>{event.action}</Link>
                  </td>
                  <td>{event.actor ? `${event.actor.name} · ${event.actor.title}` : "System / anonymous"}</td>
                  <td>{event.organization?.name ?? "—"}</td>
                  <td>{event.targetLabel ?? event.targetId ?? "—"}</td>
                  <td>
                    <div className="stack small-gap">
                      <span>{event.summary}</span>
                      {event.requestId ? (
                        <Link className="muted" href={buildAuditHref({ requestId: event.requestId, pageSize })}>
                          Request {event.requestId}
                        </Link>
                      ) : null}
                      {metadataPreview ? <span className="muted">{metadataPreview}</span> : null}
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
