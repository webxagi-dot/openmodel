import { Prisma, ReportVisibility, SubmissionStatus } from "@/generated/prisma/sqlite";

import { AuditDimension } from "@/lib/types";
import { prisma } from "@/lib/prisma";
import { getStatusLabel } from "@/lib/submissions";

const publicStatuses: SubmissionStatus[] = [
  "in_review",
  "changes_requested",
  "approved",
  "rejected"
];

const reportInclude = {
  organization: true,
  artifacts: {
    orderBy: {
      createdAt: "asc"
    }
  },
  reviewEvents: {
    orderBy: {
      createdAt: "asc"
    }
  },
  assignments: {
    orderBy: {
      assignedAt: "asc"
    },
    include: {
      reviewer: {
        select: {
          id: true,
          name: true,
          email: true,
          title: true
        }
      }
    }
  },
  reportPublisher: {
    select: {
      id: true,
      name: true,
      email: true,
      title: true
    }
  },
  publishedResourceVersion: {
    select: {
      id: true,
      version: true,
      publishedAt: true,
      resource: {
        select: {
          slug: true,
          resourceType: true
        }
      }
    }
  }
} satisfies Prisma.SubmissionInclude;

export type ReportRecord = Prisma.SubmissionGetPayload<{
  include: typeof reportInclude;
}>;

export async function listPublishedReports(limit?: number) {
  return prisma.submission.findMany({
    where: {
      reportVisibility: ReportVisibility.public,
      status: {
        in: publicStatuses
      }
    },
    include: reportInclude,
    orderBy: {
      updatedAt: "desc"
    },
    take: limit
  });
}

export async function getPublishedReportById(id: string) {
  const report = await prisma.submission.findUnique({
    where: { id },
    include: reportInclude
  });

  if (
    !report ||
    report.reportVisibility !== ReportVisibility.public ||
    !publicStatuses.includes(report.status)
  ) {
    return null;
  }

  return report;
}

export function getReportStatusTone(status: SubmissionStatus) {
  if (status === "approved") {
    return "verified" as const;
  }

  if (status === "in_review" || status === "changes_requested") {
    return "reviewed" as const;
  }

  return "missing" as const;
}

export function getReportAuditDimensions(report: ReportRecord): AuditDimension[] {
  const tone = getReportStatusTone(report.status);
  const reviewedScore = report.status === "approved" ? 100 : report.status === "in_review" ? 84 : report.status === "changes_requested" ? 72 : 58;
  const hasWeights = Boolean(report.weightsUrl);
  const hasWeightLicense = Boolean(report.licenseWeights);
  const requiresWeights = report.releaseType === "model";
  const dataLabel = report.releaseType === "skill" ? "Example Fixtures" : "Training Data";

  return [
    {
      key: "code",
      label: report.releaseType === "skill" ? "Skill Source" : "Training Code",
      score: report.repositoryUrl ? 100 : 0,
      status: report.repositoryUrl ? tone : "missing",
      evidence: report.repositoryUrl
        ? report.repositoryUrl
        : report.releaseType === "skill"
          ? "No public skill source link was provided."
          : "No training code link was provided.",
      detail: report.repositoryUrl
        ? report.releaseType === "skill"
          ? "Skill source and release evidence are attached to the report."
          : "Training repository and release evidence are attached to the report."
        : report.releaseType === "skill"
          ? "A public skill repository is required to publish this report."
          : "A public training repository is required to publish this report."
    },
    {
      key: "data",
      label: dataLabel,
      score: report.dataUrl ? 100 : 0,
      status: report.dataUrl ? tone : "missing",
      evidence: report.dataUrl
        ? report.dataUrl
        : report.releaseType === "skill"
          ? "No public fixtures or example-data link was provided."
          : "No training data link was provided.",
      detail: report.dataUrl
        ? report.releaseType === "skill"
          ? "The skill includes public fixtures, sample inputs, or replayable example assets."
          : "The release includes a public data source or reproducible data recipe link."
        : report.releaseType === "skill"
          ? "Skills must publish example fixtures or other replayable public inputs."
          : "A public data source or reproducible recipe is required."
    },
    {
      key: "weights",
      label: report.releaseType === "dataset" ? "Artifact Completeness" : report.releaseType === "skill" ? "Package Completeness" : "Weights",
      score: requiresWeights ? (hasWeights ? reviewedScore : 0) : 100,
      status: requiresWeights ? (hasWeights ? tone : "missing") : tone,
      evidence: requiresWeights
        ? hasWeights
          ? report.weightsUrl ?? ""
          : "No weights link was provided."
        : report.releaseType === "skill"
          ? "Skill releases do not require model weights."
          : "Dataset releases do not require model weights.",
      detail: requiresWeights
        ? hasWeights
          ? "Model weights are linked and available for reviewer verification."
          : "Model releases must provide downloadable weights."
        : report.releaseType === "skill"
          ? "Skill releases satisfy the openness requirement through source code, fixtures, manifests, and review evidence."
          : "Dataset releases satisfy the openness requirement through code, data, documentation, and review evidence."
    },
    {
      key: "license",
      label: "License Separation",
      score: report.licenseCode && report.licenseData && (!requiresWeights || hasWeightLicense) ? reviewedScore : 45,
      status: report.licenseCode && report.licenseData && (!requiresWeights || hasWeightLicense) ? tone : "missing",
      evidence: `${report.licenseCode} / ${report.licenseData}${report.licenseWeights ? ` / ${report.licenseWeights}` : ""}`,
      detail: "Code, data, and weight licensing is tracked as separate review inputs instead of a single generic label."
    },
    {
      key: "reproducibility",
      label: "Reproducibility",
      score: Math.min(100, Math.max(reviewedScore, Math.round(report.reproducibilityNotes.length / 2))),
      status: report.reproducibilityNotes ? tone : "missing",
      evidence: report.reproducibilityNotes,
      detail: "Review notes capture hardware, recipes, evaluation traces, and expected reproduction deltas."
    }
  ];
}

export function getReportAuditScore(report: ReportRecord) {
  const dimensions = getReportAuditDimensions(report);
  return Math.round(dimensions.reduce((total, item) => total + item.score, 0) / dimensions.length);
}

export function getReportHeadline(report: ReportRecord) {
  switch (report.status) {
    case "approved":
      return "Approved for public listing with a publishable openness record.";
    case "changes_requested":
      return "Reviewed publicly with open issues that require follow-up evidence.";
    case "in_review":
      return "Under active review with evidence already visible to the community.";
    case "rejected":
      return "Published as a rejected record to preserve transparency around the review outcome.";
    default:
      return "Review status is currently pending publication.";
  }
}

export function getReportSummary(report: ReportRecord) {
  return `${getStatusLabel(report.status)} · ${report.organization.name} · ${report.releaseType}`;
}

export function getReportStats(reports: ReportRecord[]) {
  return reports.reduce(
    (accumulator, report) => {
      accumulator.total += 1;
      if (report.status === "approved") accumulator.approved += 1;
      if (report.status === "in_review") accumulator.inReview += 1;
      if (report.status === "changes_requested") accumulator.changesRequested += 1;
      if (report.status === "rejected") accumulator.rejected += 1;
      return accumulator;
    },
    { total: 0, approved: 0, inReview: 0, changesRequested: 0, rejected: 0 }
  );
}
