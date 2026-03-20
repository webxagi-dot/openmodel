import { createHash } from "crypto";

import { BackgroundJobStatus, BackgroundJobType, Prisma } from "@/generated/prisma/sqlite";

import { getUserById } from "@/lib/auth";
import {
  assertBackgroundJobSignalNotAborted,
  computeBackgroundJobRetryDelayMs,
  formatBackgroundJobErrorSummary,
  formatBackgroundJobResultSummary,
  formatBackgroundJobRetrySummary,
  formatBackgroundJobStaleSummary,
  getBackgroundJobRuntimePolicy,
  isBackgroundJobTimeoutError,
  parseBackgroundJobPayload,
  runBackgroundJobWithTimeout,
  serializeBackgroundJobPayload
} from "@/lib/job-runtime";
import { getAuditRetentionDays, pruneAuditEvents, recordAuditEventSafely } from "@/lib/audit";
import { logEvent } from "@/lib/logger";
import { recordBackgroundJobLifecycleMetric, recordBackgroundJobMetric } from "@/lib/metrics";
import { createUserNotifications } from "@/lib/notifications";
import { prisma } from "@/lib/prisma";
import { getArtifactStorageConfig, readArtifactFile } from "@/lib/storage";
import { runReminderSweep } from "@/lib/submissions";

const backgroundJobInclude = {
  createdBy: {
    select: {
      id: true,
      name: true,
      email: true,
      title: true
    }
  },
  organization: {
    select: {
      id: true,
      slug: true,
      name: true
    }
  }
} satisfies Prisma.BackgroundJobInclude;

export type BackgroundJobRecord = Prisma.BackgroundJobGetPayload<{
  include: typeof backgroundJobInclude;
}>;

export type BackgroundJobRunSummary = {
  scanned: number;
  succeeded: number;
  failed: number;
  retried: number;
  timedOut: number;
  staleRecovered: number;
  staleFailed: number;
  scopeLabel: string;
};

type JobRunScope = "all" | "global" | "organization";

function getScopeLabel(input: { scope?: JobRunScope; organizationName?: string | null }) {
  return input.scope === "organization"
    ? `${input.organizationName || "Organization"} workspace`
    : input.scope === "global"
      ? "global queue"
      : "all queues";
}

function createInitialRunSummary(input: { scope?: JobRunScope; organizationName?: string | null }): BackgroundJobRunSummary {
  return {
    scanned: 0,
    succeeded: 0,
    failed: 0,
    retried: 0,
    timedOut: 0,
    staleRecovered: 0,
    staleFailed: 0,
    scopeLabel: getScopeLabel(input)
  };
}

async function notifyBackgroundJobSuccess(job: BackgroundJobRecord, resultSummary: string) {
  if (!job.createdById) {
    return;
  }

  await createUserNotifications({
    userIds: [job.createdById],
    title: `Job completed: ${job.jobType.replaceAll("_", " ")}`,
    body: resultSummary,
    eventType: "background_job_completed",
    level: "success",
    actionUrl: "/jobs",
    organizationId: job.organization?.id
  });
}

async function notifyBackgroundJobFailure(job: BackgroundJobRecord, message: string) {
  if (!job.createdById) {
    return;
  }

  await createUserNotifications({
    userIds: [job.createdById],
    title: `Job failed: ${job.jobType.replaceAll("_", " ")}`,
    body: message,
    eventType: "background_job_failed",
    level: "critical",
    actionUrl: "/jobs",
    organizationId: job.organization?.id
  });
}

async function recordBackgroundJobAudit(input: {
  action: string;
  actorId: string;
  job: BackgroundJobRecord;
  summary: string;
  metadata?: Record<string, unknown>;
}) {
  await recordAuditEventSafely({
    action: input.action,
    category: "ops",
    summary: input.summary,
    actorId: input.actorId,
    organizationId: input.job.organization?.id,
    targetType: "background_job",
    targetId: input.job.id,
    targetLabel: input.job.scopeLabel || input.job.organization?.name || input.job.jobType,
    metadata: {
      jobId: input.job.id,
      jobType: input.job.jobType,
      scopeLabel: input.job.scopeLabel,
      organizationSlug: input.job.organization?.slug || null,
      ...input.metadata
    }
  });
}

export async function listBackgroundJobs(organizationSlug?: string) {
  return prisma.backgroundJob.findMany({
    where: organizationSlug
      ? {
          organization: {
            slug: organizationSlug
          }
        }
      : undefined,
    include: backgroundJobInclude,
    orderBy: [{ createdAt: "desc" }]
  });
}

export async function enqueueBackgroundJob(input: {
  createdById: string;
  jobType: BackgroundJobType;
  organizationSlug?: string;
}) {
  const actor = await getUserById(input.createdById);

  if (!actor) {
    throw new Error("Actor not found");
  }

  const organization = input.organizationSlug
    ? await prisma.organization.findUnique({
        where: {
          slug: input.organizationSlug
        },
        select: {
          id: true,
          slug: true,
          name: true
        }
      })
    : null;

  return prisma.backgroundJob.create({
    data: {
      createdById: actor.id,
      jobType: input.jobType,
      organizationId: organization?.id,
      scopeLabel: organization ? `${organization.name} workspace` : "global queue",
      payload: serializeBackgroundJobPayload(input.jobType, {
        organizationSlug: organization?.slug
      })
    },
    include: backgroundJobInclude
  });
}

async function runArtifactReconcile(job: BackgroundJobRecord, signal?: AbortSignal) {
  assertBackgroundJobSignalNotAborted(signal);

  const { driver } = getArtifactStorageConfig();
  const artifacts = await prisma.submissionArtifact.findMany({
    where: {
      storagePath: {
        not: null
      },
      submission: job.organization
        ? {
            organizationId: job.organization.id
          }
        : undefined
    },
    select: {
      id: true,
      storagePath: true,
      checksumSha256: true
    }
  });

  let verified = 0;
  let backfilled = 0;
  let mismatched = 0;
  let missing = 0;

  for (const artifact of artifacts) {
    assertBackgroundJobSignalNotAborted(signal);

    if (!artifact.storagePath) {
      continue;
    }

    try {
      const bytes = await readArtifactFile(artifact.storagePath);
      assertBackgroundJobSignalNotAborted(signal);
      const checksumSha256 = createHash("sha256").update(bytes).digest("hex");

      if (!artifact.checksumSha256) {
        await prisma.submissionArtifact.update({
          where: {
            id: artifact.id
          },
          data: {
            checksumSha256
          }
        });
        backfilled += 1;
        continue;
      }

      if (artifact.checksumSha256 === checksumSha256) {
        verified += 1;
      } else {
        mismatched += 1;
      }
    } catch {
      missing += 1;
    }
  }

  return [
    `${verified} artifacts verified`,
    `${backfilled} checksums backfilled`,
    mismatched > 0 ? `${mismatched} mismatched` : null,
    missing > 0 ? `${missing} missing` : null,
    `storage ${driver}`
  ]
    .filter(Boolean)
    .join(" · ");
}

async function runIdentityProviderAudit(signal?: AbortSignal) {
  assertBackgroundJobSignalNotAborted(signal);

  const [providers, accounts] = await Promise.all([
    prisma.identityProvider.count({ where: { enabled: true } }),
    prisma.oAuthAccount.count()
  ]);

  assertBackgroundJobSignalNotAborted(signal);
  return `${providers} enabled providers · ${accounts} linked SSO accounts`;
}

async function runAuditRetention(job: BackgroundJobRecord, fallbackActorId: string, signal?: AbortSignal) {
  assertBackgroundJobSignalNotAborted(signal);

  const retentionDays = getAuditRetentionDays();
  const result = await pruneAuditEvents({
    retentionDays,
    organizationId: job.organization?.id || undefined
  });

  assertBackgroundJobSignalNotAborted(signal);

  await recordAuditEventSafely({
    action: "ops.audit_retention_completed",
    category: "ops",
    summary: `Audit retention pruned ${result.deletedCount} events older than ${retentionDays} days.`,
    actorId: job.createdById || fallbackActorId,
    organizationId: job.organization?.id,
    targetType: "audit_trail",
    targetLabel: job.scopeLabel || (job.organization ? `${job.organization.name} workspace` : "global queue"),
    metadata: {
      retentionDays,
      cutoff: result.cutoff.toISOString(),
      deletedCount: result.deletedCount,
      organizationSlug: job.organization?.slug || null
    }
  });

  return `${result.deletedCount} audit events pruned · retention ${retentionDays} days`;
}

async function processBackgroundJob(job: BackgroundJobRecord, fallbackActorId: string, signal: AbortSignal) {
  switch (job.jobType) {
    case BackgroundJobType.reminder_sweep: {
      const payload = parseBackgroundJobPayload(job.jobType, job.payload);
      const summary = await runReminderSweep({
        actorId: job.createdById || fallbackActorId,
        organizationSlug: payload.organizationSlug || job.organization?.slug || undefined,
        signal
      });
      return `${summary.created} reminders created · ${summary.escalated} escalated`;
    }
    case BackgroundJobType.artifact_reconcile:
      return runArtifactReconcile(job, signal);
    case BackgroundJobType.identity_provider_audit:
      return runIdentityProviderAudit(signal);
    case BackgroundJobType.audit_retention:
      return runAuditRetention(job, fallbackActorId, signal);
    default:
      return "No processor configured";
  }
}

async function resolveRunScope(input: { scope?: JobRunScope; organizationSlug?: string }) {
  if (input.scope !== "organization") {
    return null;
  }

  if (!input.organizationSlug) {
    throw new Error("Organization scope requires an organization slug");
  }

  const organization = await prisma.organization.findUnique({
    where: {
      slug: input.organizationSlug
    },
    select: {
      id: true,
      slug: true,
      name: true
    }
  });

  if (!organization) {
    throw new Error("Organization not found");
  }

  return organization;
}

async function recoverStaleRunningJobs(input: {
  actorId: string;
  scope?: JobRunScope;
  organizationId?: string | null;
}) {
  const where: Prisma.BackgroundJobWhereInput = {
    status: BackgroundJobStatus.running
  };

  if (input.scope === "global") {
    where.organizationId = null;
  }

  if (input.scope === "organization") {
    where.organizationId = input.organizationId ?? null;
  }

  const runningJobs = await prisma.backgroundJob.findMany({
    where,
    include: backgroundJobInclude,
    orderBy: [{ startedAt: "asc" }, { updatedAt: "asc" }]
  });

  const summary = {
    staleRecovered: 0,
    staleFailed: 0
  };

  for (const job of runningJobs) {
    if (!job.startedAt) {
      continue;
    }

    const policy = getBackgroundJobRuntimePolicy(job.jobType);
    const staleBefore = new Date(Date.now() - policy.staleAfterMs);

    if (job.startedAt >= staleBefore) {
      continue;
    }

    const attemptNumber = Math.max(job.attempts, 1);
    const staleSummary = formatBackgroundJobStaleSummary({
      attemptNumber,
      maxAttempts: policy.maxAttempts,
      startedAt: job.startedAt,
      staleAfterMs: policy.staleAfterMs
    });
    const durationMs = Math.max(0, Date.now() - job.startedAt.getTime());
    const canRetry = attemptNumber < policy.maxAttempts;

    const updateResult = await prisma.backgroundJob.updateMany({
      where: {
        id: job.id,
        status: BackgroundJobStatus.running
      },
      data: canRetry
        ? {
            status: BackgroundJobStatus.queued,
            startedAt: null,
            finishedAt: null,
            scheduledAt: new Date(),
            resultSummary: staleSummary,
            lastError: staleSummary
          }
        : {
            status: BackgroundJobStatus.failed,
            finishedAt: new Date(),
            resultSummary: null,
            lastError: staleSummary
          }
    });

    if (updateResult.count !== 1) {
      continue;
    }

    if (canRetry) {
      summary.staleRecovered += 1;
      recordBackgroundJobLifecycleMetric({
        jobType: job.jobType,
        event: "stale_requeued"
      });
      logEvent("warn", "background_job.stale_requeued", {
        jobId: job.id,
        jobType: job.jobType,
        actorId: input.actorId,
        organizationId: job.organization?.id,
        durationMs,
        attempts: attemptNumber,
        maxAttempts: policy.maxAttempts,
        summary: staleSummary
      });
      await recordBackgroundJobAudit({
        action: "ops.background_job_stale_requeued",
        actorId: input.actorId,
        job,
        summary: staleSummary,
        metadata: {
          attemptNumber,
          maxAttempts: policy.maxAttempts,
          durationMs
        }
      });
      continue;
    }

    summary.staleFailed += 1;
    recordBackgroundJobLifecycleMetric({
      jobType: job.jobType,
      event: "stale_failed"
    });
    recordBackgroundJobMetric({
      jobType: job.jobType,
      status: "failed",
      durationMs
    });
    logEvent("error", "background_job.stale_failed", {
      jobId: job.id,
      jobType: job.jobType,
      actorId: input.actorId,
      organizationId: job.organization?.id,
      durationMs,
      attempts: attemptNumber,
      maxAttempts: policy.maxAttempts,
      error: staleSummary
    });
    await recordBackgroundJobAudit({
      action: "ops.background_job_stale_failed",
      actorId: input.actorId,
      job,
      summary: staleSummary,
      metadata: {
        attemptNumber,
        maxAttempts: policy.maxAttempts,
        durationMs
      }
    });
    await notifyBackgroundJobFailure(job, staleSummary);
  }

  return summary;
}

export async function runQueuedJobs(input: {
  actorId: string;
  limit?: number;
  scope?: JobRunScope;
  organizationSlug?: string;
}) {
  const actor = await getUserById(input.actorId);

  if (!actor) {
    throw new Error("Actor not found");
  }

  const organization = await resolveRunScope(input);
  const recovered = await recoverStaleRunningJobs({
    actorId: actor.id,
    scope: input.scope,
    organizationId: organization?.id
  });
  const where: Prisma.BackgroundJobWhereInput = {
    status: BackgroundJobStatus.queued,
    scheduledAt: {
      lte: new Date()
    }
  };

  if (input.scope === "global") {
    where.organizationId = null;
  }

  if (input.scope === "organization") {
    where.organizationId = organization?.id;
  }

  const jobs = await prisma.backgroundJob.findMany({
    where,
    include: backgroundJobInclude,
    orderBy: [{ scheduledAt: "asc" }, { createdAt: "asc" }],
    take: input.limit ?? 10
  });

  const summary = createInitialRunSummary({
    scope: input.scope,
    organizationName: organization?.name
  });
  summary.staleRecovered = recovered.staleRecovered;
  summary.staleFailed = recovered.staleFailed;

  for (const job of jobs) {
    const startedAt = new Date();
    const claim = await prisma.backgroundJob.updateMany({
      where: {
        id: job.id,
        status: BackgroundJobStatus.queued,
        scheduledAt: {
          lte: startedAt
        }
      },
      data: {
        status: BackgroundJobStatus.running,
        startedAt,
        finishedAt: null,
        attempts: {
          increment: 1
        },
        resultSummary: null,
        lastError: null
      }
    });

    if (claim.count !== 1) {
      continue;
    }

    summary.scanned += 1;

    const jobStartedAt = Date.now();
    const policy = getBackgroundJobRuntimePolicy(job.jobType);
    const attemptNumber = job.attempts + 1;

    logEvent("info", "background_job.started", {
      jobId: job.id,
      jobType: job.jobType,
      scopeLabel: job.scopeLabel,
      organizationId: job.organization?.id,
      actorId: job.createdById || actor.id,
      attemptNumber,
      maxAttempts: policy.maxAttempts,
      timeoutMs: policy.timeoutMs
    });

    try {
      const resultSummary = formatBackgroundJobResultSummary(
        await runBackgroundJobWithTimeout(job.jobType, (signal) => processBackgroundJob(job, actor.id, signal))
      );
      await prisma.backgroundJob.update({
        where: { id: job.id },
        data: {
          status: BackgroundJobStatus.succeeded,
          finishedAt: new Date(),
          resultSummary,
          lastError: null
        }
      });

      const durationMs = Date.now() - jobStartedAt;

      recordBackgroundJobMetric({
        jobType: job.jobType,
        status: "succeeded",
        durationMs
      });
      logEvent("info", "background_job.succeeded", {
        jobId: job.id,
        jobType: job.jobType,
        scopeLabel: job.scopeLabel,
        organizationId: job.organization?.id,
        actorId: job.createdById || actor.id,
        durationMs,
        attemptNumber,
        resultSummary
      });

      await notifyBackgroundJobSuccess(job, resultSummary);
      summary.succeeded += 1;
    } catch (error) {
      const message = formatBackgroundJobErrorSummary(error);
      const durationMs = Date.now() - jobStartedAt;
      const timedOut = isBackgroundJobTimeoutError(error);

      if (timedOut) {
        summary.timedOut += 1;
        recordBackgroundJobLifecycleMetric({
          jobType: job.jobType,
          event: "timed_out"
        });
      }

      if (attemptNumber < policy.maxAttempts) {
        const nextAttemptNumber = attemptNumber + 1;
        const retryDelayMs = computeBackgroundJobRetryDelayMs(job.jobType, attemptNumber);
        const retryAt = new Date(Date.now() + retryDelayMs);
        const retrySummary = formatBackgroundJobRetrySummary({
          attemptNumber: nextAttemptNumber,
          maxAttempts: policy.maxAttempts,
          retryAt,
          reason: message
        });

        await prisma.backgroundJob.update({
          where: { id: job.id },
          data: {
            status: BackgroundJobStatus.queued,
            scheduledAt: retryAt,
            startedAt: null,
            finishedAt: null,
            resultSummary: retrySummary,
            lastError: message
          }
        });

        recordBackgroundJobLifecycleMetric({
          jobType: job.jobType,
          event: "retried"
        });
        logEvent("warn", "background_job.retry_scheduled", {
          jobId: job.id,
          jobType: job.jobType,
          scopeLabel: job.scopeLabel,
          organizationId: job.organization?.id,
          actorId: job.createdById || actor.id,
          durationMs,
          attemptNumber,
          nextAttemptNumber,
          maxAttempts: policy.maxAttempts,
          retryDelayMs,
          retryAt: retryAt.toISOString(),
          timedOut,
          error: message
        });
        await recordBackgroundJobAudit({
          action: "ops.background_job_retry_scheduled",
          actorId: actor.id,
          job,
          summary: retrySummary,
          metadata: {
            attemptNumber,
            nextAttemptNumber,
            maxAttempts: policy.maxAttempts,
            retryDelayMs,
            retryAt: retryAt.toISOString(),
            durationMs,
            timedOut,
            error: message
          }
        });

        summary.retried += 1;
        continue;
      }

      await prisma.backgroundJob.update({
        where: { id: job.id },
        data: {
          status: BackgroundJobStatus.failed,
          finishedAt: new Date(),
          resultSummary: null,
          lastError: message
        }
      });

      recordBackgroundJobMetric({
        jobType: job.jobType,
        status: "failed",
        durationMs
      });
      logEvent("error", "background_job.failed", {
        jobId: job.id,
        jobType: job.jobType,
        scopeLabel: job.scopeLabel,
        organizationId: job.organization?.id,
        actorId: job.createdById || actor.id,
        durationMs,
        attemptNumber,
        maxAttempts: policy.maxAttempts,
        timedOut,
        error: message
      });
      await recordBackgroundJobAudit({
        action: timedOut ? "ops.background_job_timed_out" : "ops.background_job_failed",
        actorId: actor.id,
        job,
        summary: message,
        metadata: {
          attemptNumber,
          maxAttempts: policy.maxAttempts,
          durationMs,
          timedOut,
          error: message
        }
      });
      await notifyBackgroundJobFailure(job, message);

      summary.failed += 1;
    }
  }

  return summary;
}

export function getBackgroundJobStatusLabel(status: string) {
  return status.replaceAll("_", " ");
}

export function getBackgroundJobTypeLabel(jobType: string) {
  switch (jobType) {
    case "reminder_sweep":
      return "Reminder sweep";
    case "artifact_reconcile":
      return "Artifact reconcile";
    case "identity_provider_audit":
      return "Identity provider audit";
    case "audit_retention":
      return "Audit retention";
    default:
      return jobType.replaceAll("_", " ");
  }
}
