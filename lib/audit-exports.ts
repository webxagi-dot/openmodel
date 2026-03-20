import "server-only";

import { type AuditEventRecord, parseAuditMetadata } from "@/lib/audit";

export type AuditExportFilters = {
  limit: number;
  action?: string;
  category?: string;
  requestId?: string;
};

type AuditWindowSummary = {
  windowHours: number;
  total: number;
  auth: number;
  submissions: number;
  ops: number;
  community: number;
};

type AuditExportEvent = {
  id: string;
  createdAt: string;
  action: string;
  category: string;
  summary: string;
  actor: {
    id: string;
    name: string;
    email: string;
    title: string;
    role: string;
  } | null;
  organization: {
    id: string;
    slug: string;
    name: string;
  } | null;
  target: {
    type: string | null;
    id: string | null;
    label: string | null;
  };
  request: {
    requestId: string | null;
    ipAddress: string | null;
    userAgent: string | null;
  };
  metadata: Record<string, unknown> | null;
};

type AuditTrailExportOptions = {
  exportedAt?: string | null;
};

function sanitizeSegment(value?: string) {
  if (!value) {
    return null;
  }

  const normalized = value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 32);

  return normalized || null;
}

function toIso(value: Date) {
  return value.toISOString();
}

function normalizeAuditEvent(event: AuditEventRecord): AuditExportEvent {
  return {
    id: event.id,
    createdAt: toIso(event.createdAt),
    action: event.action,
    category: event.category,
    summary: event.summary,
    actor: event.actor
      ? {
          id: event.actor.id,
          name: event.actor.name,
          email: event.actor.email,
          title: event.actor.title,
          role: event.actor.role
        }
      : null,
    organization: event.organization
      ? {
          id: event.organization.id,
          slug: event.organization.slug,
          name: event.organization.name
        }
      : null,
    target: {
      type: event.targetType ?? null,
      id: event.targetId ?? null,
      label: event.targetLabel ?? null
    },
    request: {
      requestId: event.requestId ?? null,
      ipAddress: event.ipAddress ?? null,
      userAgent: event.userAgent ?? null
    },
    metadata: parseAuditMetadata(event.metadataJson)
  };
}

function buildExportSummary(events: AuditExportEvent[]) {
  const categories = {
    auth: 0,
    submission: 0,
    ops: 0,
    community: 0,
    other: 0
  };
  const actionCounts = new Map<string, number>();
  const organizations = new Set<string>();
  const actors = new Set<string>();
  const requestIds = new Set<string>();

  events.forEach((event) => {
    if (event.category === "auth") {
      categories.auth += 1;
    } else if (event.category === "submission") {
      categories.submission += 1;
    } else if (event.category === "ops") {
      categories.ops += 1;
    } else if (event.category === "community") {
      categories.community += 1;
    } else {
      categories.other += 1;
    }

    actionCounts.set(event.action, (actionCounts.get(event.action) || 0) + 1);

    if (event.organization?.id) {
      organizations.add(event.organization.id);
    }

    if (event.actor?.id) {
      actors.add(event.actor.id);
    }

    if (event.request.requestId) {
      requestIds.add(event.request.requestId);
    }
  });

  return {
    eventCount: events.length,
    categories,
    uniqueOrganizations: organizations.size,
    uniqueActors: actors.size,
    uniqueRequestIds: requestIds.size,
    topActions: Array.from(actionCounts.entries())
      .sort((left, right) => right[1] - left[1] || left[0].localeCompare(right[0]))
      .slice(0, 10)
      .map(([action, count]) => ({ action, count }))
  };
}

export function getAuditTrailExportedAt(events: AuditEventRecord[]) {
  return events[0] ? toIso(events[0].createdAt) : null;
}

export function buildAuditTrailExportPayload(input: {
  events: AuditEventRecord[];
  summary: AuditWindowSummary;
  filters: AuditExportFilters;
  exportedAt?: string | null;
}) {
  const normalizedEvents = input.events.map(normalizeAuditEvent);

  return {
    version: 1,
    exportedAt: input.exportedAt === undefined ? getAuditTrailExportedAt(input.events) : input.exportedAt,
    filters: input.filters,
    activityWindowSummary: input.summary,
    exportSummary: buildExportSummary(normalizedEvents),
    events: normalizedEvents
  };
}

export function renderAuditTrailMarkdown(input: {
  events: AuditEventRecord[];
  summary: AuditWindowSummary;
  filters: AuditExportFilters;
  exportedAt?: string | null;
}) {
  const payload = buildAuditTrailExportPayload(input);
  const lines = [
    "# Operational Audit Trail Export",
    "",
    `- Exported at: ${payload.exportedAt || "n/a"}`,
    `- Included events: ${payload.exportSummary.eventCount}`,
    `- Requested limit: ${payload.filters.limit}`,
    `- Filter category: ${payload.filters.category || "all"}`,
    `- Filter action: ${payload.filters.action || "all"}`,
    `- Filter request ID: ${payload.filters.requestId || "all"}`,
    "",
    "## Activity window summary",
    "",
    `- Last ${payload.activityWindowSummary.windowHours}h total: ${payload.activityWindowSummary.total}`,
    `- Auth: ${payload.activityWindowSummary.auth}`,
    `- Submission: ${payload.activityWindowSummary.submissions}`,
    `- Ops: ${payload.activityWindowSummary.ops}`,
    `- Community: ${payload.activityWindowSummary.community}`,
    "",
    "## Export summary",
    "",
    `- Unique actors: ${payload.exportSummary.uniqueActors}`,
    `- Unique organizations: ${payload.exportSummary.uniqueOrganizations}`,
    `- Unique request IDs: ${payload.exportSummary.uniqueRequestIds}`,
    `- Auth events: ${payload.exportSummary.categories.auth}`,
    `- Submission events: ${payload.exportSummary.categories.submission}`,
    `- Ops events: ${payload.exportSummary.categories.ops}`,
    `- Community events: ${payload.exportSummary.categories.community}`,
    payload.exportSummary.categories.other > 0 ? `- Other events: ${payload.exportSummary.categories.other}` : null,
    "",
    "## Top actions",
    ""
  ].filter((line): line is string => line !== null);

  if (payload.exportSummary.topActions.length === 0) {
    lines.push("No actions recorded.");
    lines.push("");
  } else {
    payload.exportSummary.topActions.forEach((item) => {
      lines.push(`- ${item.action}: ${item.count}`);
    });
    lines.push("");
  }

  lines.push("## Events");
  lines.push("");

  if (payload.events.length === 0) {
    lines.push("No audit events matched the current filters.");
    lines.push("");
    return lines.join("\n");
  }

  payload.events.forEach((event) => {
    lines.push(`### ${event.createdAt} · ${event.action}`);
    lines.push(`- Category: ${event.category}`);
    lines.push(`- Summary: ${event.summary}`);
    lines.push(`- Actor: ${event.actor ? `${event.actor.name} (${event.actor.email})` : "System / anonymous"}`);
    lines.push(`- Organization: ${event.organization?.name || "n/a"}`);
    lines.push(`- Target: ${event.target.label || event.target.id || "n/a"}`);
    lines.push(`- Request ID: ${event.request.requestId || "n/a"}`);

    if (event.metadata) {
      lines.push(`- Metadata: ${JSON.stringify(event.metadata)}`);
    }

    lines.push("");
  });

  return lines.join("\n");
}

export function renderAuditTrailNdjson(input: {
  events: AuditEventRecord[];
  summary: AuditWindowSummary;
  filters: AuditExportFilters;
  exportedAt?: string | null;
}) {
  const payload = buildAuditTrailExportPayload(input);
  return payload.events.map((event) => JSON.stringify(event)).join("\n");
}

export function getAuditTrailExportFileStem(filters: AuditExportFilters) {
  const parts = [
    "audit-trail",
    sanitizeSegment(filters.category),
    sanitizeSegment(filters.action),
    filters.requestId ? `req-${sanitizeSegment(filters.requestId)?.slice(0, 16) || "filtered"}` : null
  ].filter(Boolean);

  return parts.join("-");
}
