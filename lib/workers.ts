import { Prisma, WorkerStatus } from "@/generated/prisma/sqlite";

import { prisma } from "@/lib/prisma";
import { runQueuedJobs } from "@/lib/jobs";

export const workerHeartbeatWindowMs = 1000 * 60 * 15;

const workerInclude = {
  organization: {
    select: {
      id: true,
      slug: true,
      name: true
    }
  }
} satisfies Prisma.JobWorkerInclude;

export type JobWorkerRecord = Prisma.JobWorkerGetPayload<{
  include: typeof workerInclude;
}>;

export type WorkerRuntimeRecord = JobWorkerRecord & {
  effectiveStatus: WorkerStatus;
  queuedJobsCount: number;
  resolvedScopeLabel: string;
};

function deriveWorkerStatus(worker: JobWorkerRecord) {
  if (!worker.enabled) {
    return WorkerStatus.offline;
  }

  if (!worker.lastHeartbeatAt) {
    return worker.status === WorkerStatus.running ? WorkerStatus.running : WorkerStatus.offline;
  }

  const isStale = Date.now() - worker.lastHeartbeatAt.getTime() > workerHeartbeatWindowMs;

  if (worker.status === WorkerStatus.running && !isStale) {
    return WorkerStatus.running;
  }

  if (isStale) {
    return WorkerStatus.offline;
  }

  return WorkerStatus.idle;
}

function getResolvedScopeLabel(worker: JobWorkerRecord) {
  if (worker.scopeLabel) {
    return worker.scopeLabel;
  }

  return worker.organization?.name ? `${worker.organization.name} workspace` : "global queue";
}

function decorateWorker(worker: JobWorkerRecord, queuedJobsCount: number): WorkerRuntimeRecord {
  return {
    ...worker,
    effectiveStatus: deriveWorkerStatus(worker),
    queuedJobsCount,
    resolvedScopeLabel: getResolvedScopeLabel(worker)
  };
}

export async function listWorkers() {
  const [workers, queuedJobs] = await Promise.all([
    prisma.jobWorker.findMany({
      include: workerInclude,
      orderBy: [{ organizationId: "asc" }, { label: "asc" }]
    }),
    prisma.backgroundJob.findMany({
      where: {
        status: "queued"
      },
      select: {
        organizationId: true
      }
    })
  ]);

  const globalQueuedJobs = queuedJobs.filter((job) => !job.organizationId).length;
  const organizationCounts = new Map<string, number>();

  for (const job of queuedJobs) {
    if (!job.organizationId) {
      continue;
    }

    organizationCounts.set(job.organizationId, (organizationCounts.get(job.organizationId) ?? 0) + 1);
  }

  return workers.map((worker) =>
    decorateWorker(worker, worker.organizationId ? organizationCounts.get(worker.organizationId) ?? 0 : globalQueuedJobs)
  );
}

export async function getWorkerBySlug(slug: string) {
  const worker = await prisma.jobWorker.findUnique({
    where: { slug },
    include: workerInclude
  });

  if (!worker) {
    return null;
  }

  const queuedJobsCount = await prisma.backgroundJob.count({
    where: {
      status: "queued",
      organizationId: worker.organizationId ?? null
    }
  });

  return decorateWorker(worker, queuedJobsCount);
}

export async function heartbeatWorker(slug: string, summary?: string) {
  const worker = await prisma.jobWorker.findUnique({
    where: { slug },
    include: workerInclude
  });

  if (!worker) {
    throw new Error("Worker not found");
  }

  const updated = await prisma.jobWorker.update({
    where: { slug },
    data: {
      lastHeartbeatAt: new Date(),
      status: worker.enabled ? (worker.status === WorkerStatus.running ? WorkerStatus.running : WorkerStatus.idle) : WorkerStatus.offline,
      lastSummary: summary ?? worker.lastSummary,
      lastError: worker.lastError
    },
    include: workerInclude
  });

  const queuedJobsCount = await prisma.backgroundJob.count({
    where: {
      status: "queued",
      organizationId: updated.organizationId ?? null
    }
  });

  return decorateWorker(updated, queuedJobsCount);
}

export async function setWorkerOffline(input: {
  slug: string;
  summary?: string;
  lastError?: string | null;
}) {
  const worker = await prisma.jobWorker.findUnique({
    where: { slug: input.slug },
    include: workerInclude
  });

  if (!worker) {
    throw new Error("Worker not found");
  }

  const updated = await prisma.jobWorker.update({
    where: { slug: input.slug },
    data: {
      status: WorkerStatus.offline,
      lastHeartbeatAt: new Date(),
      lastSummary: input.summary ?? worker.lastSummary,
      lastError: input.lastError === undefined ? worker.lastError : input.lastError
    },
    include: workerInclude
  });

  const queuedJobsCount = await prisma.backgroundJob.count({
    where: {
      status: "queued",
      organizationId: updated.organizationId ?? null
    }
  });

  return decorateWorker(updated, queuedJobsCount);
}

export async function runWorkerTick(input: { slug: string; actorId: string; limit?: number }) {
  const worker = await prisma.jobWorker.findUnique({
    where: { slug: input.slug },
    include: workerInclude
  });

  if (!worker) {
    throw new Error("Worker not found");
  }

  if (!worker.enabled) {
    throw new Error("Worker is disabled");
  }

  const startedAt = new Date();
  const staleHeartbeatBefore = new Date(Date.now() - workerHeartbeatWindowMs);
  const claim = await prisma.jobWorker.updateMany({
    where: {
      slug: worker.slug,
      enabled: true,
      OR: [
        {
          status: {
            not: WorkerStatus.running
          }
        },
        {
          lastHeartbeatAt: null
        },
        {
          lastHeartbeatAt: {
            lt: staleHeartbeatBefore
          }
        }
      ]
    },
    data: {
      status: WorkerStatus.running,
      lastHeartbeatAt: startedAt,
      lastError: null
    }
  });

  if (claim.count !== 1) {
    throw new Error("Worker is already running");
  }

  try {
    const summary = await runQueuedJobs({
      actorId: input.actorId,
      limit: input.limit,
      scope: worker.organization?.slug ? "organization" : "global",
      organizationSlug: worker.organization?.slug ?? undefined
    });

    const lastSummary = [
      `${summary.scanned} jobs scanned`,
      `${summary.succeeded} succeeded`,
      `${summary.failed} failed`,
      summary.retried > 0 ? `${summary.retried} retried` : null,
      summary.timedOut > 0 ? `${summary.timedOut} timed out` : null,
      summary.staleRecovered > 0 ? `${summary.staleRecovered} stale recovered` : null,
      summary.staleFailed > 0 ? `${summary.staleFailed} stale failed` : null
    ]
      .filter(Boolean)
      .join(" · ");
    const updated = await prisma.jobWorker.update({
      where: { slug: worker.slug },
      data: {
        status: WorkerStatus.idle,
        lastHeartbeatAt: new Date(),
        lastRunAt: new Date(),
        lastSummary,
        lastError: null
      },
      include: workerInclude
    });

    const queuedJobsCount = await prisma.backgroundJob.count({
      where: {
        status: "queued",
        organizationId: updated.organizationId ?? null
      }
    });

    return {
      worker: decorateWorker(updated, queuedJobsCount),
      summary
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Worker run failed";

    await prisma.jobWorker.update({
      where: { slug: worker.slug },
      data: {
        status: WorkerStatus.idle,
        lastHeartbeatAt: new Date(),
        lastRunAt: new Date(),
        lastError: message
      }
    });

    throw new Error(message);
  }
}

export function getWorkerStatusLabel(status: string) {
  switch (status) {
    case "idle":
      return "Idle";
    case "running":
      return "Running";
    case "offline":
      return "Offline";
    default:
      return status.replaceAll("_", " ");
  }
}
