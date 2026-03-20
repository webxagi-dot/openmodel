import { getReportAuditDimensions, getReportAuditScore, getReportHeadline, type ReportRecord } from "@/lib/reports";

type ExportOrganization = {
  id: string;
  slug: string;
  name: string;
};

type ExportPerson = {
  id: string;
  name: string;
  email: string;
  title: string;
};

type ExportArtifact = {
  id: string;
  label: string;
  artifactType: string;
  url: string;
  fileName?: string | null;
  mimeType?: string | null;
  sizeBytes?: number | null;
  checksumSha256?: string | null;
  createdAt: Date;
};

type ExportReviewEvent = {
  id: string;
  actor: string;
  eventType: string;
  note: string;
  createdAt: Date;
};

type ExportAssignment = {
  id: string;
  assignedAt: Date;
  dueAt: Date;
  completedAt: Date | null;
  reviewer: ExportPerson;
  assignedBy?: ExportPerson;
};

export type AuditExportSource = {
  id: string;
  slug: string;
  releaseName: string;
  releaseType: string;
  summary: string;
  status: string;
  reportVisibility: string;
  repositoryUrl: string;
  dataUrl: string;
  weightsUrl?: string | null;
  licenseCode: string;
  licenseData: string;
  licenseWeights?: string | null;
  reproducibilityNotes: string;
  evidenceNotes?: string | null;
  submitterName: string;
  contactEmail: string;
  createdAt: Date;
  updatedAt: Date;
  reviewedAt?: Date | null;
  reportPublishedAt?: Date | null;
  organization: ExportOrganization;
  artifacts: ExportArtifact[];
  reviewEvents: ExportReviewEvent[];
  assignments: ExportAssignment[];
  reportPublisher?: ExportPerson | null;
};

type AuditExportOptions = {
  exportedAt?: string | null;
};

function toIso(value?: Date | null) {
  return value ? value.toISOString() : null;
}

export function getAuditExportedAt(source: AuditExportSource) {
  return toIso(source.reportPublishedAt ?? source.reviewedAt ?? source.updatedAt ?? source.createdAt);
}

export function buildAuditExportPayload(source: AuditExportSource, options: AuditExportOptions = {}) {
  const auditDimensions = getReportAuditDimensions(source as ReportRecord);
  const auditScore = getReportAuditScore(source as ReportRecord);
  const headline = getReportHeadline(source as ReportRecord);

  return {
    version: 1,
    exportedAt: options.exportedAt === undefined ? getAuditExportedAt(source) : options.exportedAt,
    release: {
      id: source.id,
      slug: source.slug,
      releaseName: source.releaseName,
      releaseType: source.releaseType,
      summary: source.summary,
      status: source.status,
      reportVisibility: source.reportVisibility,
      organization: source.organization,
      submitterName: source.submitterName,
      contactEmail: source.contactEmail,
      links: {
        repositoryUrl: source.repositoryUrl,
        dataUrl: source.dataUrl,
        weightsUrl: source.weightsUrl ?? null
      },
      licenses: {
        code: source.licenseCode,
        data: source.licenseData,
        weights: source.licenseWeights ?? null
      },
      reproducibilityNotes: source.reproducibilityNotes,
      evidenceNotes: source.evidenceNotes ?? null,
      createdAt: toIso(source.createdAt),
      updatedAt: toIso(source.updatedAt),
      reviewedAt: toIso(source.reviewedAt),
      reportPublishedAt: toIso(source.reportPublishedAt)
    },
    audit: {
      score: auditScore,
      headline,
      dimensions: auditDimensions
    },
    assignments: source.assignments.map((assignment) => ({
      id: assignment.id,
      assignedAt: toIso(assignment.assignedAt),
      dueAt: toIso(assignment.dueAt),
      completedAt: toIso(assignment.completedAt),
      reviewer: assignment.reviewer,
      assignedBy: assignment.assignedBy ?? null
    })),
    artifacts: source.artifacts.map((artifact) => ({
      id: artifact.id,
      label: artifact.label,
      artifactType: artifact.artifactType,
      url: artifact.url,
      fileName: artifact.fileName ?? null,
      mimeType: artifact.mimeType ?? null,
      sizeBytes: artifact.sizeBytes ?? null,
      checksumSha256: artifact.checksumSha256 ?? null,
      createdAt: toIso(artifact.createdAt)
    })),
    timeline: source.reviewEvents.map((event) => ({
      id: event.id,
      actor: event.actor,
      eventType: event.eventType,
      note: event.note,
      createdAt: toIso(event.createdAt)
    })),
    reportPublisher: source.reportPublisher ?? null
  };
}

export function renderAuditExportMarkdown(source: AuditExportSource, options: AuditExportOptions = {}) {
  const payload = buildAuditExportPayload(source, options);
  const lines = [
    `# ${payload.release.releaseName}`,
    "",
    payload.audit.headline,
    "",
    `- Release type: ${payload.release.releaseType}`,
    `- Status: ${payload.release.status}`,
    `- Report visibility: ${payload.release.reportVisibility}`,
    `- Organization: ${payload.release.organization.name}`,
    `- Audit score: ${payload.audit.score}`,
    `- Exported at: ${payload.exportedAt || "n/a"}`,
    "",
    "## Public links",
    "",
    `- Training code: ${payload.release.links.repositoryUrl}`,
    `- Training data: ${payload.release.links.dataUrl}`,
    `- Weights: ${payload.release.links.weightsUrl || "n/a"}`,
    "",
    "## Licensing",
    "",
    `- Code: ${payload.release.licenses.code}`,
    `- Data: ${payload.release.licenses.data}`,
    `- Weights: ${payload.release.licenses.weights || "n/a"}`,
    "",
    "## Audit dimensions",
    ""
  ];

  payload.audit.dimensions.forEach((dimension) => {
    lines.push(`### ${dimension.label}`);
    lines.push(`- Status: ${dimension.status}`);
    lines.push(`- Score: ${dimension.score}`);
    lines.push(`- Evidence: ${dimension.evidence}`);
    lines.push(`- Detail: ${dimension.detail}`);
    lines.push("");
  });

  lines.push("## Reproducibility notes");
  lines.push("");
  lines.push(payload.release.reproducibilityNotes);
  lines.push("");

  if (payload.release.evidenceNotes) {
    lines.push("## Reviewer context");
    lines.push("");
    lines.push(payload.release.evidenceNotes);
    lines.push("");
  }

  lines.push("## Assignments");
  lines.push("");
  if (payload.assignments.length === 0) {
    lines.push("No assignments recorded.");
    lines.push("");
  } else {
    payload.assignments.forEach((assignment) => {
      lines.push(`- ${assignment.reviewer.name} · due ${assignment.dueAt || "n/a"}${assignment.completedAt ? ` · completed ${assignment.completedAt}` : ""}`);
    });
    lines.push("");
  }

  lines.push("## Artifacts");
  lines.push("");
  if (payload.artifacts.length === 0) {
    lines.push("No artifacts attached.");
    lines.push("");
  } else {
    payload.artifacts.forEach((artifact) => {
      lines.push(`- ${artifact.label} (${artifact.artifactType}) · ${artifact.url}${artifact.checksumSha256 ? ` · sha256 ${artifact.checksumSha256}` : ""}`);
    });
    lines.push("");
  }

  lines.push("## Review timeline");
  lines.push("");
  if (payload.timeline.length === 0) {
    lines.push("No review events recorded.");
  } else {
    payload.timeline.forEach((event) => {
      lines.push(`- ${event.createdAt} · ${event.actor} · ${event.eventType}`);
      lines.push(`  - ${event.note}`);
    });
  }

  return lines.join("\n");
}

function sanitizeSegment(value: string) {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 48);
}

export function getAuditExportFileStem(source: AuditExportSource) {
  const slug = sanitizeSegment(source.slug || source.releaseName || source.id || "submission-audit");
  return `${slug}-audit-export`;
}
