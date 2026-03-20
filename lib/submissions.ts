import { Prisma, ReminderKind, ReportVisibility, SubmissionStatus } from "@/generated/prisma/sqlite";

import { getUserById } from "@/lib/auth";
import { assertBackgroundJobSignalNotAborted } from "@/lib/job-runtime";
import { createUserNotifications } from "@/lib/notifications";
import { prisma } from "@/lib/prisma";
import {
  getSubmissionPublishedResourceLink,
  publishApprovedSubmissionToCatalog
} from "@/lib/submission-publication";
import {
  ArtifactUploadInput,
  ReportPublicationInput,
  ReviewUpdateInput,
  ReviewerAssignmentInput,
  SubmissionInput,
  submissionStatuses
} from "@/lib/validation";

const dueSoonWindowMs = 1000 * 60 * 60 * 12;
const escalationWindowMs = 1000 * 60 * 60 * 24;

const submissionInclude = {
  organization: true,
  artifacts: {
    orderBy: {
      createdAt: "asc"
    },
    include: {
      uploadedBy: {
        select: {
          id: true,
          name: true,
          email: true,
          title: true
        }
      }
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
      },
      assignedBy: {
        select: {
          id: true,
          name: true,
          email: true,
          title: true
        }
      },
      reminders: {
        orderBy: {
          createdAt: "desc"
        },
        include: {
          actor: {
            select: {
              id: true,
              name: true,
              email: true,
              title: true
            }
          }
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

const assignmentSweepInclude = {
  submission: {
    select: {
      id: true,
      releaseName: true,
      organization: {
        select: {
          id: true,
          name: true,
          slug: true
        }
      }
    }
  },
  reviewer: {
    select: {
      id: true,
      name: true,
      email: true,
      title: true
    }
  },
  reminders: {
    orderBy: {
      createdAt: "desc"
    }
  }
} satisfies Prisma.ReviewerAssignmentInclude;

export type SubmissionRecord = Prisma.SubmissionGetPayload<{
  include: typeof submissionInclude;
}>;

export type AssignmentRecord = SubmissionRecord["assignments"][number];
export type ReminderRecord = AssignmentRecord["reminders"][number];
export type AssignmentAlertState = "healthy" | "due_soon" | "overdue" | "escalated" | "completed";
export type OperationalAlert = {
  assignmentId: string;
  submissionId: string;
  releaseName: string;
  organizationName: string;
  organizationSlug: string;
  reviewerName: string;
  state: AssignmentAlertState;
  dueAt: Date;
  reminder: ReminderRecord | null;
};

type AssignmentSweepRecord = Prisma.ReviewerAssignmentGetPayload<{
  include: typeof assignmentSweepInclude;
}>;

type StoredArtifactInput = ArtifactUploadInput & {
  actorId: string;
  artifactId: string;
  fileName: string;
  mimeType?: string;
  sizeBytes?: number;
  checksumSha256?: string;
  storagePath: string;
  url: string;
};

function parseStatusFilter(status?: string): SubmissionStatus | undefined {
  if (!status) {
    return undefined;
  }

  return submissionStatuses.includes(status as (typeof submissionStatuses)[number])
    ? (status as SubmissionStatus)
    : undefined;
}

function getReminderCooldownMs(reminderKind: ReminderKind) {
  switch (reminderKind) {
    case ReminderKind.due_soon:
      return dueSoonWindowMs;
    case ReminderKind.overdue:
      return dueSoonWindowMs;
    case ReminderKind.escalated:
      return escalationWindowMs;
    default:
      return dueSoonWindowMs;
  }
}

function getTargetReminderKind(dueAt: Date, completedAt: Date | null, now = new Date()) {
  if (completedAt) {
    return null;
  }

  const msUntilDue = dueAt.getTime() - now.getTime();

  if (msUntilDue <= -escalationWindowMs) {
    return ReminderKind.escalated;
  }

  if (msUntilDue < 0) {
    return ReminderKind.overdue;
  }

  if (msUntilDue <= dueSoonWindowMs) {
    return ReminderKind.due_soon;
  }

  return null;
}

function hasRecentReminder(
  reminders: Array<{ reminderKind: ReminderKind; createdAt: Date; sentAt: Date | null }>,
  reminderKind: ReminderKind,
  now = new Date()
) {
  const cooldownMs = getReminderCooldownMs(reminderKind);

  return reminders.some((reminder) => {
    if (reminder.reminderKind !== reminderKind) {
      return false;
    }

    const referenceTime = reminder.sentAt ?? reminder.createdAt;
    return now.getTime() - referenceTime.getTime() < cooldownMs;
  });
}

function buildReminderNote(assignment: AssignmentSweepRecord, reminderKind: ReminderKind) {
  const deadline = formatAssignmentDeadline(assignment.dueAt);

  switch (reminderKind) {
    case ReminderKind.due_soon:
      return `Reminder sent to ${assignment.reviewer.name} for ${assignment.submission.releaseName}. SLA deadline is ${deadline}.`;
    case ReminderKind.overdue:
      return `Overdue notice sent to ${assignment.reviewer.name} for ${assignment.submission.releaseName}. SLA passed at ${deadline}.`;
    case ReminderKind.escalated:
      return `Escalation created for ${assignment.reviewer.name} on ${assignment.submission.releaseName}. SLA breach passed ${deadline}.`;
    default:
      return `Reminder logged for ${assignment.reviewer.name}.`;
  }
}

export async function listSubmissions(status?: string) {
  const statusFilter = parseStatusFilter(status);

  return prisma.submission.findMany({
    where: statusFilter ? { status: statusFilter } : undefined,
    include: submissionInclude,
    orderBy: {
      createdAt: "desc"
    }
  });
}

export async function getSubmissionById(id: string) {
  return prisma.submission.findUnique({
    where: { id },
    include: submissionInclude
  });
}

export async function listSubmissionsByOrganization(organizationSlug: string) {
  return prisma.submission.findMany({
    where: {
      organization: {
        slug: organizationSlug
      }
    },
    include: submissionInclude,
    orderBy: {
      updatedAt: "desc"
    }
  });
}

export async function getOrganizationWorkspace(organizationSlug: string) {
  return prisma.organization.findUnique({
    where: { slug: organizationSlug },
    include: {
      members: {
        orderBy: {
          name: "asc"
        },
        select: {
          id: true,
          name: true,
          email: true,
          title: true,
          role: true
        }
      },
      submissions: {
        include: submissionInclude,
        orderBy: {
          updatedAt: "desc"
        }
      }
    }
  });
}

export async function getSubmissionStats() {
  const [total, grouped] = await Promise.all([
    prisma.submission.count(),
    prisma.submission.groupBy({
      by: ["status"],
      _count: {
        _all: true
      }
    })
  ]);

  const counts = grouped.reduce<Record<string, number>>((accumulator, item) => {
    accumulator[item.status] = item._count._all;
    return accumulator;
  }, {});

  return {
    total,
    submitted: counts.submitted ?? 0,
    inReview: counts.in_review ?? 0,
    changesRequested: counts.changes_requested ?? 0,
    approved: counts.approved ?? 0,
    rejected: counts.rejected ?? 0
  };
}

export function getStatusMetrics(submissions: SubmissionRecord[]) {
  return submissions.reduce(
    (accumulator, submission) => {
      accumulator.total += 1;
      accumulator[submission.status] += 1;
      if (isSubmissionOverdue(submission)) {
        accumulator.overdue += 1;
      }
      if (submission.reportVisibility === ReportVisibility.public) {
        accumulator.published += 1;
      }
      return accumulator;
    },
    {
      total: 0,
      draft: 0,
      submitted: 0,
      in_review: 0,
      changes_requested: 0,
      approved: 0,
      rejected: 0,
      overdue: 0,
      published: 0
    }
  );
}

export function getOperationalMetrics(submissions: SubmissionRecord[]) {
  return submissions.reduce(
    (accumulator, submission) => {
      submission.assignments.forEach((assignment) => {
        const state = getAssignmentAlertState(assignment);

        if (state === "due_soon") {
          accumulator.dueSoon += 1;
        }

        if (state === "overdue") {
          accumulator.overdue += 1;
        }

        if (state === "escalated") {
          accumulator.escalated += 1;
        }
      });

      return accumulator;
    },
    {
      dueSoon: 0,
      overdue: 0,
      escalated: 0
    }
  );
}

export function listOperationalAlerts(submissions: SubmissionRecord[], limit = 6) {
  const severityOrder: Record<AssignmentAlertState, number> = {
    escalated: 0,
    overdue: 1,
    due_soon: 2,
    healthy: 3,
    completed: 4
  };

  return submissions
    .flatMap((submission) =>
      submission.assignments.map<OperationalAlert | null>((assignment) => {
        const state = getAssignmentAlertState(assignment);

        if (state === "healthy" || state === "completed") {
          return null;
        }

        return {
          assignmentId: assignment.id,
          submissionId: submission.id,
          releaseName: submission.releaseName,
          organizationName: submission.organization.name,
          organizationSlug: submission.organization.slug,
          reviewerName: assignment.reviewer.name,
          state,
          dueAt: assignment.dueAt,
          reminder: getLatestAssignmentReminder(assignment)
        };
      })
    )
    .filter((item): item is OperationalAlert => Boolean(item))
    .sort((left, right) => {
      const severityDelta = severityOrder[left.state] - severityOrder[right.state];
      if (severityDelta !== 0) {
        return severityDelta;
      }

      return left.dueAt.getTime() - right.dueAt.getTime();
    })
    .slice(0, limit);
}

export async function createSubmission(input: SubmissionInput) {
  const codeArtifactLabel = input.releaseType === "skill" ? "Skill source" : "Repository";
  const dataArtifactLabel =
    input.releaseType === "skill"
      ? "Example fixtures"
      : input.releaseType === "dataset"
        ? "Source data"
        : "Training data";
  const manifestArtifactLabel = input.releaseType === "skill" ? "Skill manifest" : "Artifact manifest";
  const benchmarkArtifactLabel = input.releaseType === "skill" ? "Validation report" : "Benchmark report";
  const organization = await prisma.organization.upsert({
    where: {
      slug: input.organizationSlug
    },
    update: {
      name: input.organizationName,
      contactEmail: input.contactEmail
    },
    create: {
      slug: input.organizationSlug,
      name: input.organizationName,
      contactEmail: input.contactEmail,
      summary: `${input.organizationName} submitted a release for L3 openness review.`
    }
  });

  const submission = await prisma.submission.create({
    data: {
      releaseType: input.releaseType,
      status: "submitted",
      reportVisibility: "private",
      releaseName: input.releaseName,
      slug: input.slug,
      summary: input.summary,
      repositoryUrl: input.repositoryUrl,
      dataUrl: input.dataUrl,
      weightsUrl: input.weightsUrl,
      licenseCode: input.licenseCode,
      licenseData: input.licenseData,
      licenseWeights: input.licenseWeights,
      reproducibilityNotes: input.reproducibilityNotes,
      evidenceNotes: input.evidenceNotes,
      submitterName: input.submitterName,
      contactEmail: input.contactEmail,
      organizationId: organization.id,
      artifacts: {
        create: [
          {
            label: codeArtifactLabel,
            artifactType: "code",
            url: input.repositoryUrl
          },
          {
            label: dataArtifactLabel,
            artifactType: "data",
            url: input.dataUrl
          },
          ...(input.weightsUrl
            ? [
                {
                  label: "Weights",
                  artifactType: "weights",
                  url: input.weightsUrl
                }
              ]
            : []),
          ...(input.artifactManifestUrl
            ? [
                {
                  label: manifestArtifactLabel,
                  artifactType: "manifest",
                  url: input.artifactManifestUrl
                }
              ]
            : []),
          ...(input.benchmarkReportUrl
            ? [
                {
                  label: benchmarkArtifactLabel,
                  artifactType: "benchmark",
                  url: input.benchmarkReportUrl
                }
              ]
            : [])
        ]
      },
      reviewEvents: {
        create: {
          actor: "system",
          eventType: "submitted",
          note: "Submission received and queued for automated license and evidence checks."
        }
      }
    },
    include: submissionInclude
  });

  const reviewerIds = await listReviewerIds();
  await createUserNotifications({
    userIds: reviewerIds,
    title: `New submission: ${submission.releaseName}`,
    body: `${submission.organization.name} submitted a new ${submission.releaseType} release for openness review.`,
    eventType: "submission_created",
    level: "info",
    actionUrl: `/dashboard/${submission.id}`,
    organizationId: submission.organizationId,
    submissionId: submission.id
  });

  return submission;
}

async function listOrganizationAdminIds(organizationId: string, excludeUserId?: string) {
  const users = await prisma.user.findMany({
    where: {
      role: "org_admin",
      organizationId,
      id: excludeUserId ? { not: excludeUserId } : undefined
    },
    select: {
      id: true
    }
  });

  return users.map((user) => user.id);
}

async function listReviewerIds(excludeUserId?: string) {
  const users = await prisma.user.findMany({
    where: {
      role: "reviewer",
      id: excludeUserId ? { not: excludeUserId } : undefined
    },
    select: {
      id: true
    }
  });

  return users.map((user) => user.id);
}

async function listSubmissionReviewerIds(submissionId: string, excludeUserId?: string) {
  const assignments = await prisma.reviewerAssignment.findMany({
    where: {
      submissionId,
      reviewerId: excludeUserId ? { not: excludeUserId } : undefined
    },
    select: {
      reviewerId: true
    }
  });

  return assignments.map((assignment) => assignment.reviewerId);
}

async function listSubmissionStakeholderIds(
  submissionId: string,
  organizationId: string,
  excludeUserId?: string
) {
  const [adminIds, reviewerIds] = await Promise.all([
    listOrganizationAdminIds(organizationId, excludeUserId),
    listSubmissionReviewerIds(submissionId, excludeUserId)
  ]);

  return Array.from(new Set([...adminIds, ...reviewerIds]));
}

export async function updateSubmissionStatus(id: string, input: ReviewUpdateInput) {
  const actor = await getUserById(input.actorId);

  if (!actor) {
    throw new Error("Actor not found");
  }

  const now = new Date();

  const submission = await prisma.$transaction(async (tx) => {
    await tx.submission.update({
      where: { id },
      data: {
        status: input.status,
        reviewStartedAt: input.status === "in_review" ? now : undefined,
        reviewedAt:
          input.status === "approved" ||
          input.status === "rejected" ||
          input.status === "changes_requested"
            ? now
            : undefined,
        assignments: {
          updateMany: {
            where: {
              completedAt: null
            },
            data:
              input.status === "approved" || input.status === "rejected"
                ? { completedAt: now }
                : {}
          }
        },
        reviewEvents: {
          create: {
            actor: actor.name,
            eventType: input.status,
            note: input.note
          }
        }
      }
    });

    if (input.status === "approved") {
      await publishApprovedSubmissionToCatalog(tx, id, actor.id, actor.name, now);
    }

    const updatedSubmission = await tx.submission.findUnique({
      where: { id },
      include: submissionInclude
    });

    if (!updatedSubmission) {
      throw new Error("Submission not found after update");
    }

    return updatedSubmission;
  });

  const publishedResource = getSubmissionPublishedResourceLink(submission);
  const stakeholderIds = await listSubmissionStakeholderIds(submission.id, submission.organizationId, actor.id);
  await createUserNotifications({
    userIds: stakeholderIds,
    title: `${submission.releaseName} moved to ${getStatusLabel(submission.status)}`,
    body: publishedResource
      ? `${input.note}

Published to ${publishedResource.href} as ${publishedResource.version}.`
      : input.note,
    eventType: "submission_status_updated",
    level:
      submission.status === "approved"
        ? "success"
        : submission.status === "changes_requested" || submission.status === "rejected"
          ? "warning"
          : "info",
    actionUrl: `/dashboard/${submission.id}`,
    organizationId: submission.organizationId,
    submissionId: submission.id
  });

  return submission;
}

export async function assignReviewer(submissionId: string, input: ReviewerAssignmentInput) {
  const reviewer = await getUserById(input.reviewerId);
  const actor = await getUserById(input.actorId);

  if (!reviewer || reviewer.role !== "reviewer") {
    throw new Error("Reviewer not found");
  }

  if (!actor) {
    throw new Error("Actor not found");
  }

  const dueAt = new Date(Date.now() + input.slaHours * 60 * 60 * 1000);

  await prisma.reviewerAssignment.upsert({
    where: {
      submissionId_reviewerId: {
        submissionId,
        reviewerId: reviewer.id
      }
    },
    update: {
      reviewerName: reviewer.name,
      reviewerEmail: reviewer.email,
      assignedById: actor.id,
      dueAt,
      completedAt: null
    },
    create: {
      submissionId,
      reviewerId: reviewer.id,
      reviewerName: reviewer.name,
      reviewerEmail: reviewer.email,
      assignedById: actor.id,
      dueAt
    }
  });

  const submission = await prisma.submission.update({
    where: { id: submissionId },
    data: {
      reviewEvents: {
        create: {
          actor: actor.name,
          eventType: "reviewer_assigned",
          note: `${reviewer.name} was assigned with a ${input.slaHours}h SLA.`
        }
      }
    },
    include: submissionInclude
  });

  await createUserNotifications({
    userIds: [reviewer.id],
    title: `Assigned to ${submission.releaseName}`,
    body: `${actor.name} assigned you with a ${input.slaHours}h SLA.`,
    eventType: "reviewer_assigned",
    level: "info",
    actionUrl: `/dashboard/${submission.id}`,
    organizationId: submission.organizationId,
    submissionId: submission.id
  });

  return submission;
}

export async function updateReportVisibility(submissionId: string, input: ReportPublicationInput) {
  const actor = await getUserById(input.actorId);

  if (!actor) {
    throw new Error("Actor not found");
  }

  const now = new Date();
  const isPublic = input.visibility === "public";

  const submission = await prisma.submission.update({
    where: { id: submissionId },
    data: {
      reportVisibility: input.visibility,
      reportPublishedAt: isPublic ? now : null,
      reportPublisherId: isPublic ? actor.id : null,
      reviewEvents: {
        create: {
          actor: actor.name,
          eventType: isPublic ? "report_published" : "report_hidden",
          note: input.note
        }
      }
    },
    include: submissionInclude
  });

  const adminIds = await listOrganizationAdminIds(submission.organizationId, actor.id);
  await createUserNotifications({
    userIds: adminIds,
    title: isPublic
      ? `Public report published for ${submission.releaseName}`
      : `Public report hidden for ${submission.releaseName}`,
    body: input.note,
    eventType: isPublic ? "report_published" : "report_hidden",
    level: isPublic ? "success" : "warning",
    actionUrl: `/dashboard/${submission.id}`,
    organizationId: submission.organizationId,
    submissionId: submission.id
  });

  return submission;
}

export async function createSubmissionArtifact(submissionId: string, input: StoredArtifactInput) {
  const actor = await getUserById(input.actorId);

  if (!actor) {
    throw new Error("Actor not found");
  }

  const submission = await prisma.submission.update({
    where: { id: submissionId },
    data: {
      artifacts: {
        create: {
          id: input.artifactId,
          label: input.label,
          artifactType: input.artifactType,
          url: input.url,
          fileName: input.fileName,
          mimeType: input.mimeType,
          sizeBytes: input.sizeBytes,
          checksumSha256: input.checksumSha256,
          storagePath: input.storagePath,
          uploadedById: actor.id
        }
      },
      reviewEvents: {
        create: {
          actor: actor.name,
          eventType: "artifact_uploaded",
          note: `${input.label} was uploaded as ${input.fileName}${input.checksumSha256 ? ` (sha256 ${input.checksumSha256.slice(0, 12)}…)` : ""}.`
        }
      }
    },
    include: submissionInclude
  });

  const stakeholderIds = await listSubmissionStakeholderIds(submission.id, submission.organizationId, actor.id);
  await createUserNotifications({
    userIds: stakeholderIds,
    title: `New evidence uploaded for ${submission.releaseName}`,
    body: `${actor.name} uploaded ${input.label}.`,
    eventType: "artifact_uploaded",
    level: "info",
    actionUrl: `/dashboard/${submission.id}`,
    organizationId: submission.organizationId,
    submissionId: submission.id
  });

  return submission;
}

export async function getArtifactById(id: string) {
  return prisma.submissionArtifact.findUnique({
    where: { id },
    include: {
      submission: {
        select: {
          id: true,
          status: true,
          reportVisibility: true,
          organization: {
            select: {
              slug: true,
              name: true
            }
          }
        }
      }
    }
  });
}

export async function runReminderSweep(input: { actorId: string; organizationSlug?: string; signal?: AbortSignal }) {
  const actor = await getUserById(input.actorId);

  if (!actor) {
    throw new Error("Actor not found");
  }

  assertBackgroundJobSignalNotAborted(input.signal);

  const now = new Date();
  const assignments = await prisma.reviewerAssignment.findMany({
    where: {
      completedAt: null,
      submission: input.organizationSlug
        ? {
            organization: {
              slug: input.organizationSlug
            }
          }
        : undefined
    },
    include: assignmentSweepInclude,
    orderBy: {
      dueAt: "asc"
    }
  });

  const summary = {
    scanned: assignments.length,
    created: 0,
    dueSoon: 0,
    overdue: 0,
    escalated: 0
  };

  for (const assignment of assignments) {
    assertBackgroundJobSignalNotAborted(input.signal);

    const reminderKind = getTargetReminderKind(assignment.dueAt, assignment.completedAt, now);

    if (!reminderKind || hasRecentReminder(assignment.reminders, reminderKind, now)) {
      continue;
    }

    const note = buildReminderNote(assignment, reminderKind);

    await prisma.assignmentReminder.create({
      data: {
        assignmentId: assignment.id,
        reminderKind,
        note,
        sentAt: now,
        actorId: actor.id
      }
    });

    if (reminderKind === ReminderKind.escalated) {
      await prisma.reviewEvent.create({
        data: {
          submissionId: assignment.submission.id,
          actor: actor.name,
          eventType: "reminder_escalated",
          note
        }
      });
    }

    const notificationUserIds = [assignment.reviewer.id];
    if (reminderKind === ReminderKind.escalated) {
      const adminIds = await listOrganizationAdminIds(assignment.submission.organization.id, actor.id);
      notificationUserIds.push(...adminIds);
    }

    await createUserNotifications({
      userIds: notificationUserIds,
      title:
        reminderKind === ReminderKind.due_soon
          ? `SLA due soon for ${assignment.submission.releaseName}`
          : reminderKind === ReminderKind.overdue
            ? `SLA overdue for ${assignment.submission.releaseName}`
            : `SLA escalated for ${assignment.submission.releaseName}`,
      body: note,
      eventType: "assignment_reminder",
      level:
        reminderKind === ReminderKind.escalated
          ? "critical"
          : "warning",
      actionUrl: `/dashboard/${assignment.submission.id}`,
      organizationId: assignment.submission.organization.id,
      submissionId: assignment.submission.id
    });

    summary.created += 1;

    if (reminderKind === ReminderKind.due_soon) {
      summary.dueSoon += 1;
    }

    if (reminderKind === ReminderKind.overdue) {
      summary.overdue += 1;
    }

    if (reminderKind === ReminderKind.escalated) {
      summary.escalated += 1;
    }
  }

  return summary;
}
export function getLatestAssignmentReminder(assignment: AssignmentRecord) {
  return assignment.reminders[0] ?? null;
}

export function isAssignmentDueSoon(assignment: AssignmentRecord) {
  if (assignment.completedAt) {
    return false;
  }

  const timeUntilDue = assignment.dueAt.getTime() - Date.now();
  return timeUntilDue >= 0 && timeUntilDue <= dueSoonWindowMs;
}

export function isAssignmentOverdue(assignment: AssignmentRecord) {
  return !assignment.completedAt && assignment.dueAt < new Date();
}

export function isAssignmentEscalated(assignment: AssignmentRecord) {
  if (assignment.completedAt) {
    return false;
  }

  const latestReminder = getLatestAssignmentReminder(assignment);
  if (latestReminder?.reminderKind === ReminderKind.escalated) {
    return true;
  }

  return assignment.dueAt.getTime() <= Date.now() - escalationWindowMs;
}

export function getAssignmentAlertState(assignment: AssignmentRecord): AssignmentAlertState {
  if (assignment.completedAt) {
    return "completed";
  }

  if (isAssignmentEscalated(assignment)) {
    return "escalated";
  }

  if (isAssignmentOverdue(assignment)) {
    return "overdue";
  }

  if (isAssignmentDueSoon(assignment)) {
    return "due_soon";
  }

  return "healthy";
}

export function getAssignmentAlertLabel(state: AssignmentAlertState) {
  switch (state) {
    case "due_soon":
      return "Due soon";
    case "overdue":
      return "Overdue";
    case "escalated":
      return "Escalated";
    case "completed":
      return "Completed";
    default:
      return "Healthy";
  }
}

export function isSubmissionOverdue(submission: SubmissionRecord) {
  return submission.assignments.some((assignment) => {
    const state = getAssignmentAlertState(assignment);
    return state === "overdue" || state === "escalated";
  });
}

export function formatSubmissionDate(value: Date | string) {
  return new Intl.DateTimeFormat("en", {
    year: "numeric",
    month: "short",
    day: "numeric"
  }).format(new Date(value));
}

export function formatAssignmentDeadline(value: Date | string) {
  return new Intl.DateTimeFormat("en", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit"
  }).format(new Date(value));
}

export function formatFileSize(value?: number | null) {
  if (!value) {
    return null;
  }

  if (value < 1024) {
    return `${value} B`;
  }

  if (value < 1024 * 1024) {
    return `${Math.round(value / 102.4) / 10} KB`;
  }

  return `${Math.round(value / 1024 / 102.4) / 10} MB`;
}

export function getReminderKindLabel(reminderKind: ReminderKind | string) {
  switch (reminderKind) {
    case ReminderKind.due_soon:
    case "due_soon":
      return "Due soon reminder";
    case ReminderKind.overdue:
    case "overdue":
      return "Overdue reminder";
    case ReminderKind.escalated:
    case "escalated":
      return "Escalation";
    default:
      return reminderKind.replaceAll("_", " ");
  }
}

export function getStatusLabel(status: string) {
  switch (status) {
    case "reviewer_assigned":
      return "reviewer assigned";
    case "report_published":
      return "report published";
    case "report_hidden":
      return "report hidden";
    case "artifact_uploaded":
      return "artifact uploaded";
    case "reminder_escalated":
      return "reminder escalated";
    default:
      return status.replaceAll("_", " ");
  }
}
