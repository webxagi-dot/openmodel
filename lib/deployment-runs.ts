import {
  DeploymentFailureCategory,
  DeploymentHealthState,
  DeploymentRunStatus,
  Prisma
} from "@/generated/prisma/sqlite";
import { z } from "zod";

import { getUserById } from "@/lib/auth";
import { buildDeploymentDestinationLaunchPlan } from "@/lib/deployment-destination-plans";
import { getDeploymentDestinationById, type DeploymentDestinationRecord } from "@/lib/deployment-destinations";
import { getDeploymentStackBlueprint, type DeploymentStackBlueprint } from "@/lib/deployments";
import { prisma } from "@/lib/prisma";
import { deploymentRunCreateSchema, deploymentRunUpdateSchema } from "@/lib/validation";

const deploymentRunInclude = {
  organization: {
    select: {
      id: true,
      slug: true,
      name: true
    }
  },
  destination: {
    select: {
      id: true,
      name: true,
      kind: true,
      host: true,
      sshPort: true,
      remoteUser: true,
      remotePath: true,
      environment: true,
      region: true,
      gpuClass: true,
      isPrimary: true,
      healthStatus: true,
      currentReleaseTitle: true,
      currentRunId: true,
      lastHealthyRunId: true,
      lastHealthyAt: true
    }
  },
  requestedBy: {
    select: {
      id: true,
      name: true,
      email: true,
      title: true
    }
  }
} satisfies Prisma.DeploymentRunInclude;

type DeploymentRunWithRelations = Prisma.DeploymentRunGetPayload<{
  include: typeof deploymentRunInclude;
}>;

export type DeploymentRunCreateInput = z.infer<typeof deploymentRunCreateSchema>;
export type DeploymentRunUpdateInput = z.infer<typeof deploymentRunUpdateSchema>;

export type DeploymentRunDestinationSnapshot = {
  id?: string;
  name: string;
  kind: string;
  host: string;
  sshPort: number;
  remoteUser?: string | null;
  remotePath: string;
  environment?: string | null;
  region?: string | null;
  gpuClass?: string | null;
  notes?: string | null;
  isPrimary?: boolean;
};

export type DeploymentRunTimelineStepStatus = "pending" | "running" | "completed" | "failed" | "canceled";

export type DeploymentRunTimelineStep = {
  id: string;
  label: string;
  detail: string;
  status: DeploymentRunTimelineStepStatus;
  startedAt?: string | null;
  finishedAt?: string | null;
};

export type DeploymentRunLaunchSpec = {
  adapterLabel: string;
  summary: string;
  launchCommand: string;
  commandPreview: string;
  destination: DeploymentDestinationRecord | null;
};

function truncateCommandPreview(command: string) {
  return command.length <= 220 ? command : `${command.slice(0, 217)}...`;
}

function getSerializableDestinationSnapshot(
  destination: DeploymentDestinationRecord | null
): DeploymentRunDestinationSnapshot | null {
  if (!destination) {
    return null;
  }

  return {
    id: destination.id,
    name: destination.name,
    kind: destination.kind,
    host: destination.host,
    sshPort: destination.sshPort,
    remoteUser: destination.remoteUser,
    remotePath: destination.remotePath,
    environment: destination.environment,
    region: destination.region,
    gpuClass: destination.gpuClass,
    notes: destination.notes,
    isPrimary: destination.isPrimary
  };
}

function parseDestinationSnapshot(
  snapshot: string | null
): DeploymentRunDestinationSnapshot | null {
  if (!snapshot) {
    return null;
  }

  try {
    const parsed = JSON.parse(snapshot) as DeploymentRunDestinationSnapshot;

    if (!parsed || typeof parsed !== "object") {
      return null;
    }

    return parsed;
  } catch {
    return null;
  }
}

function parseTimelineJson(value: string | null): DeploymentRunTimelineStep[] {
  if (!value) {
    return [];
  }

  try {
    const parsed = JSON.parse(value) as DeploymentRunTimelineStep[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function stringifyTimeline(timeline: DeploymentRunTimelineStep[]) {
  return JSON.stringify(timeline);
}

function buildStudioHref(input: {
  modelSlug: string;
  modelPresetId: string;
  skillSlug?: string | null;
  skillPresetId?: string | null;
  destinationId?: string | null;
}) {
  const params = new URLSearchParams({
    model: input.modelSlug,
    modelPreset: input.modelPresetId
  });

  if (input.skillSlug) {
    params.set("skill", input.skillSlug);
  }

  if (input.skillPresetId) {
    params.set("skillPreset", input.skillPresetId);
  }

  if (input.destinationId) {
    params.set("destination", input.destinationId);
  }

  return `/deploy?${params.toString()}`;
}

function buildRunTitle(blueprint: DeploymentStackBlueprint, destination: DeploymentDestinationRecord | null, adapterLabel: string) {
  const resourceLabel = blueprint.skill ? `${blueprint.model.title} + ${blueprint.skill.title}` : blueprint.model.title;
  const targetLabel = destination?.name ?? adapterLabel;

  return `${resourceLabel} → ${targetLabel}`;
}

function buildInitialTimeline(
  blueprint: DeploymentStackBlueprint,
  mode: "deploy" | "rollback" = "deploy"
): DeploymentRunTimelineStep[] {
  const validationCount = blueprint.healthchecks.length + blueprint.verifyCommands.length;

  return [
    {
      id: "preflight",
      label: "Preflight checks",
      detail: `Validate ${blueprint.preflightChecks.length} deployment preflight checks before touching the environment.`,
      status: "pending"
    },
    {
      id: mode === "rollback" ? "restore" : "bootstrap",
      label: mode === "rollback" ? "Restore previous release" : "Bootstrap runtime",
      detail:
        mode === "rollback"
          ? "Restore the last healthy release bundle, restart services, and prepare the environment for verification."
          : `Run ${blueprint.commands.length} launch commands and apply the generated adapter handoff for this stack.`,
      status: "pending"
    },
    {
      id: "validate",
      label: mode === "rollback" ? "Reconfirm destination health" : "Health and verification",
      detail: `Run ${validationCount} healthcheck and verification commands before marking the destination ready.`,
      status: "pending"
    },
    {
      id: "publish",
      label: mode === "rollback" ? "Finalize rollback" : "Finalize destination state",
      detail: "Persist the run outcome, refresh destination health, and capture the release pointer for future handoffs.",
      status: "pending"
    }
  ];
}

function getActiveTimelineIndex(status: DeploymentRunStatus) {
  switch (status) {
    case DeploymentRunStatus.preparing:
      return 0;
    case DeploymentRunStatus.running:
    case DeploymentRunStatus.rollback_running:
      return 1;
    case DeploymentRunStatus.verifying:
      return 2;
    case DeploymentRunStatus.succeeded:
    case DeploymentRunStatus.rolled_back:
      return 3;
    default:
      return 0;
  }
}

function updateTimelineForStatus(input: {
  timeline: DeploymentRunTimelineStep[];
  nextStatus: DeploymentRunStatus;
  previousStatus: DeploymentRunStatus;
  now: Date;
  failureCategory?: DeploymentFailureCategory | null;
}): DeploymentRunTimelineStep[] {
  const timestamp = input.now.toISOString();
  const nextTimeline = input.timeline.length ? input.timeline.map((step) => ({ ...step })) : [];

  if (!nextTimeline.length) {
    return nextTimeline;
  }

  if (input.nextStatus === DeploymentRunStatus.queued) {
    return nextTimeline.map((step) => ({ ...step, status: "pending", startedAt: null, finishedAt: null }));
  }

  if (input.nextStatus === DeploymentRunStatus.preparing) {
    return nextTimeline.map((step, index) => ({
      ...step,
      status: index === 0 ? "running" : "pending",
      startedAt: index === 0 ? step.startedAt ?? timestamp : step.startedAt ?? null,
      finishedAt: null
    }));
  }

  if (input.nextStatus === DeploymentRunStatus.running || input.nextStatus === DeploymentRunStatus.rollback_running) {
    return nextTimeline.map((step, index) => {
      if (index === 0) {
        return {
          ...step,
          status: "completed",
          startedAt: step.startedAt ?? timestamp,
          finishedAt: step.finishedAt ?? timestamp
        };
      }

      if (index === 1) {
        return {
          ...step,
          status: "running",
          startedAt: step.startedAt ?? timestamp,
          finishedAt: null
        };
      }

      return {
        ...step,
        status: "pending",
        startedAt: step.startedAt ?? null,
        finishedAt: null
      };
    });
  }

  if (input.nextStatus === DeploymentRunStatus.verifying) {
    return nextTimeline.map((step, index) => {
      if (index < 2) {
        return {
          ...step,
          status: "completed",
          startedAt: step.startedAt ?? timestamp,
          finishedAt: step.finishedAt ?? timestamp
        };
      }

      if (index === 2) {
        return {
          ...step,
          status: "running",
          startedAt: step.startedAt ?? timestamp,
          finishedAt: null
        };
      }

      return {
        ...step,
        status: "pending",
        startedAt: step.startedAt ?? null,
        finishedAt: null
      };
    });
  }

  if (input.nextStatus === DeploymentRunStatus.succeeded || input.nextStatus === DeploymentRunStatus.rolled_back) {
    return nextTimeline.map((step) => ({
      ...step,
      status: "completed",
      startedAt: step.startedAt ?? timestamp,
      finishedAt: step.finishedAt ?? timestamp
    }));
  }

  if (input.nextStatus === DeploymentRunStatus.failed || input.nextStatus === DeploymentRunStatus.canceled) {
    const activeIndex = getActiveTimelineIndex(input.previousStatus);

    return nextTimeline.map((step, index) => {
      if (index < activeIndex) {
        return {
          ...step,
          status: "completed",
          startedAt: step.startedAt ?? timestamp,
          finishedAt: step.finishedAt ?? timestamp
        };
      }

      if (index === activeIndex) {
        return {
          ...step,
          status: input.nextStatus === DeploymentRunStatus.failed ? "failed" : "canceled",
          startedAt: step.startedAt ?? timestamp,
          finishedAt: timestamp
        };
      }

      return step;
    });
  }

  return nextTimeline;
}

function getCurrentStepLabel(status: DeploymentRunStatus, timeline: DeploymentRunTimelineStep[]) {
  const runningStep = timeline.find((step) => step.status === "running");

  if (runningStep) {
    return runningStep.label;
  }

  switch (status) {
    case DeploymentRunStatus.queued:
      return "Waiting for execution";
    case DeploymentRunStatus.preparing:
      return "Preflight checks";
    case DeploymentRunStatus.running:
      return "Bootstrap runtime";
    case DeploymentRunStatus.verifying:
      return "Health and verification";
    case DeploymentRunStatus.succeeded:
      return "Release is live";
    case DeploymentRunStatus.failed:
      return "Operator follow-up required";
    case DeploymentRunStatus.canceled:
      return "Run canceled";
    case DeploymentRunStatus.rollback_running:
      return "Rollback in progress";
    case DeploymentRunStatus.rolled_back:
      return "Rollback completed";
    default:
      return "Queued";
  }
}

function getHealthStatusForRun(status: DeploymentRunStatus, destinationSnapshot: DeploymentRunDestinationSnapshot | null) {
  switch (status) {
    case DeploymentRunStatus.preparing:
    case DeploymentRunStatus.running:
    case DeploymentRunStatus.verifying:
    case DeploymentRunStatus.rollback_running:
      return DeploymentHealthState.drifted;
    case DeploymentRunStatus.succeeded:
    case DeploymentRunStatus.rolled_back:
      return DeploymentHealthState.healthy;
    case DeploymentRunStatus.failed:
      return destinationSnapshot ? DeploymentHealthState.degraded : DeploymentHealthState.unhealthy;
    case DeploymentRunStatus.canceled:
      return destinationSnapshot ? DeploymentHealthState.degraded : DeploymentHealthState.unknown;
    case DeploymentRunStatus.queued:
    default:
      return DeploymentHealthState.unknown;
  }
}

function inferFailureCategory(
  previousStatus: DeploymentRunStatus,
  explicit?: DeploymentFailureCategory | null
) {
  if (explicit) {
    return explicit;
  }

  switch (previousStatus) {
    case DeploymentRunStatus.preparing:
      return DeploymentFailureCategory.env_invalid;
    case DeploymentRunStatus.running:
      return DeploymentFailureCategory.bootstrap_failed;
    case DeploymentRunStatus.verifying:
      return DeploymentFailureCategory.verification_failed;
    case DeploymentRunStatus.rollback_running:
      return DeploymentFailureCategory.rollback;
    default:
      return DeploymentFailureCategory.bootstrap_failed;
  }
}

function buildAutoSummary(status: DeploymentRunStatus, actorName: string) {
  switch (status) {
    case DeploymentRunStatus.preparing:
      return `Preflight execution started by ${actorName}.`;
    case DeploymentRunStatus.running:
      return `Bootstrap heartbeat recorded by ${actorName}.`;
    case DeploymentRunStatus.verifying:
      return `Verification stage started by ${actorName}.`;
    case DeploymentRunStatus.succeeded:
      return `Deployment marked succeeded by ${actorName}.`;
    case DeploymentRunStatus.failed:
      return `Deployment marked failed by ${actorName}.`;
    case DeploymentRunStatus.canceled:
      return `Deployment canceled by ${actorName}.`;
    case DeploymentRunStatus.rollback_running:
      return `Rollback execution started by ${actorName}.`;
    case DeploymentRunStatus.rolled_back:
      return `Rollback marked complete by ${actorName}.`;
    case DeploymentRunStatus.queued:
    default:
      return `Deployment remains queued for execution.`;
  }
}

function getAllowedStatuses(currentStatus: DeploymentRunStatus): DeploymentRunStatus[] {
  switch (currentStatus) {
    case DeploymentRunStatus.queued:
      return [DeploymentRunStatus.queued, DeploymentRunStatus.preparing, DeploymentRunStatus.canceled];
    case DeploymentRunStatus.preparing:
      return [DeploymentRunStatus.preparing, DeploymentRunStatus.running, DeploymentRunStatus.failed, DeploymentRunStatus.canceled];
    case DeploymentRunStatus.running:
      return [DeploymentRunStatus.running, DeploymentRunStatus.verifying, DeploymentRunStatus.failed, DeploymentRunStatus.canceled];
    case DeploymentRunStatus.verifying:
      return [DeploymentRunStatus.verifying, DeploymentRunStatus.succeeded, DeploymentRunStatus.failed, DeploymentRunStatus.canceled];
    case DeploymentRunStatus.rollback_running:
      return [DeploymentRunStatus.rollback_running, DeploymentRunStatus.rolled_back, DeploymentRunStatus.failed, DeploymentRunStatus.canceled];
    case DeploymentRunStatus.succeeded:
    case DeploymentRunStatus.failed:
    case DeploymentRunStatus.canceled:
    case DeploymentRunStatus.rolled_back:
      return [currentStatus];
    default:
      return [currentStatus];
  }
}

function serializeDeploymentRun(run: DeploymentRunWithRelations) {
  const destinationSnapshot = parseDestinationSnapshot(run.destinationSnapshot);
  const destinationId = run.destination?.id ?? destinationSnapshot?.id ?? null;
  const timeline = parseTimelineJson(run.stepTimelineJson);

  return {
    id: run.id,
    title: run.title,
    status: run.status,
    adapterLabel: run.adapterLabel,
    stackApiPath: run.stackApiPath,
    launchCommand: run.launchCommand,
    commandPreview: run.commandPreview,
    summary: run.summary,
    logExcerpt: run.logExcerpt,
    modelSlug: run.modelSlug,
    modelPresetId: run.modelPresetId,
    skillSlug: run.skillSlug,
    skillPresetId: run.skillPresetId,
    currentStep: run.currentStep,
    failureCategory: run.failureCategory,
    healthStatus: run.healthStatus,
    rollbackOfRunId: run.rollbackOfRunId,
    timeline,
    createdAt: run.createdAt.toISOString(),
    updatedAt: run.updatedAt.toISOString(),
    startedAt: run.startedAt?.toISOString() ?? null,
    finishedAt: run.finishedAt?.toISOString() ?? null,
    lastHeartbeatAt: run.lastHeartbeatAt?.toISOString() ?? null,
    organization: run.organization,
    destination: run.destination
      ? {
          ...run.destination,
          lastHealthyAt: run.destination.lastHealthyAt?.toISOString() ?? null
        }
      : null,
    destinationSnapshot,
    requestedBy: run.requestedBy,
    studioHref: buildStudioHref({
      modelSlug: run.modelSlug,
      modelPresetId: run.modelPresetId,
      skillSlug: run.skillSlug,
      skillPresetId: run.skillPresetId,
      destinationId
    }),
    bundleHref: `${run.stackApiPath}&format=tar`,
    markdownHref: `${run.stackApiPath}&format=markdown`,
    jsonHref: run.stackApiPath,
    manifestHref: `${run.stackApiPath}&format=manifest`
  };
}

export type DeploymentRunRecord = ReturnType<typeof serializeDeploymentRun>;

export function resolveDeploymentRunLaunchSpec(input: {
  blueprint: DeploymentStackBlueprint;
  destination?: DeploymentDestinationRecord | null;
}): DeploymentRunLaunchSpec {
  if (input.destination) {
    const destinationPlan = buildDeploymentDestinationLaunchPlan(input.blueprint, input.destination);

    if (destinationPlan) {
      return {
        adapterLabel: destinationPlan.adapterLabel,
        summary: destinationPlan.summary,
        launchCommand: destinationPlan.command,
        commandPreview: truncateCommandPreview(destinationPlan.command),
        destination: input.destination
      };
    }
  }

  const adapter = input.blueprint.targetAdapters.find((item) => item.recommended) ?? input.blueprint.targetAdapters[0];

  return {
    adapterLabel: adapter.label,
    summary: adapter.summary,
    launchCommand: adapter.launchCommand,
    commandPreview: truncateCommandPreview(adapter.launchCommand),
    destination: input.destination ?? null
  };
}

export async function listOrganizationDeploymentRuns(input: {
  organizationSlug: string;
  limit?: number;
  statuses?: DeploymentRunStatus[];
}) {
  const runs = await prisma.deploymentRun.findMany({
    where: {
      organization: {
        slug: input.organizationSlug
      },
      ...(input.statuses?.length
        ? {
            status: {
              in: input.statuses
            }
          }
        : {})
    },
    include: deploymentRunInclude,
    orderBy: [{ updatedAt: "desc" }, { createdAt: "desc" }],
    ...(input.limit ? { take: input.limit } : {})
  });

  return runs.map(serializeDeploymentRun);
}

export async function getDeploymentRunById(id: string) {
  const run = await prisma.deploymentRun.findUnique({
    where: { id },
    include: deploymentRunInclude
  });

  return run ? serializeDeploymentRun(run) : null;
}

export async function getOrganizationDeploymentRunMetrics(organizationSlug: string) {
  const statuses: DeploymentRunStatus[] = [
    DeploymentRunStatus.queued,
    DeploymentRunStatus.preparing,
    DeploymentRunStatus.running,
    DeploymentRunStatus.verifying,
    DeploymentRunStatus.succeeded,
    DeploymentRunStatus.failed,
    DeploymentRunStatus.canceled,
    DeploymentRunStatus.rollback_running,
    DeploymentRunStatus.rolled_back
  ];

  const [total, ...counts] = await Promise.all([
    prisma.deploymentRun.count({
      where: {
        organization: {
          slug: organizationSlug
        }
      }
    }),
    ...statuses.map((status) =>
      prisma.deploymentRun.count({
        where: {
          organization: {
            slug: organizationSlug
          },
          status
        }
      })
    )
  ]);

  return {
    total,
    queued: counts[0],
    preparing: counts[1],
    running: counts[2],
    verifying: counts[3],
    succeeded: counts[4],
    failed: counts[5],
    canceled: counts[6],
    rollbackRunning: counts[7],
    rolledBack: counts[8]
  };
}

async function syncDestinationForRunStatus(tx: Prisma.TransactionClient, input: {
  destinationId?: string | null;
  runId: string;
  runTitle: string;
  nextStatus: DeploymentRunStatus;
  now: Date;
}) {
  if (!input.destinationId) {
    return;
  }

  const destination = await tx.deploymentDestination.findUnique({
    where: { id: input.destinationId },
    select: {
      id: true,
      currentReleaseTitle: true
    }
  });

  if (!destination) {
    return;
  }

  if (
    input.nextStatus === DeploymentRunStatus.preparing ||
    input.nextStatus === DeploymentRunStatus.running ||
    input.nextStatus === DeploymentRunStatus.verifying ||
    input.nextStatus === DeploymentRunStatus.rollback_running
  ) {
    await tx.deploymentDestination.update({
      where: { id: destination.id },
      data: {
        healthStatus: DeploymentHealthState.drifted
      }
    });

    return;
  }

  if (input.nextStatus === DeploymentRunStatus.succeeded || input.nextStatus === DeploymentRunStatus.rolled_back) {
    await tx.deploymentDestination.update({
      where: { id: destination.id },
      data: {
        healthStatus: DeploymentHealthState.healthy,
        currentReleaseTitle: input.runTitle,
        currentRunId: input.runId,
        lastHealthyRunId: input.runId,
        lastHealthyAt: input.now
      }
    });

    return;
  }

  if (input.nextStatus === DeploymentRunStatus.failed) {
    await tx.deploymentDestination.update({
      where: { id: destination.id },
      data: {
        healthStatus: destination.currentReleaseTitle ? DeploymentHealthState.degraded : DeploymentHealthState.unhealthy
      }
    });

    return;
  }

  if (input.nextStatus === DeploymentRunStatus.canceled) {
    await tx.deploymentDestination.update({
      where: { id: destination.id },
      data: {
        healthStatus: destination.currentReleaseTitle ? DeploymentHealthState.degraded : DeploymentHealthState.unknown
      }
    });
  }
}

export async function createDeploymentRun(input: {
  organizationSlug: string;
  actorId: string;
  payload: DeploymentRunCreateInput;
}) {
  const [actor, organization] = await Promise.all([
    getUserById(input.actorId),
    prisma.organization.findUnique({
      where: {
        slug: input.organizationSlug
      }
    })
  ]);

  if (!actor) {
    throw new Error("Actor not found");
  }

  if (!organization) {
    throw new Error("Organization not found");
  }

  if (!actor.organization || actor.organization.id !== organization.id) {
    throw new Error("Actor does not belong to this organization");
  }

  const blueprint = await getDeploymentStackBlueprint({
    modelSlug: input.payload.modelSlug,
    modelPresetId: input.payload.modelPresetId,
    skillSlug: input.payload.skillSlug,
    skillPresetId: input.payload.skillPresetId
  });

  if (!blueprint) {
    throw new Error("Deployment stack blueprint not found");
  }

  const destination = input.payload.destinationId
    ? await getDeploymentDestinationById(input.payload.destinationId)
    : null;

  if (input.payload.destinationId && !destination) {
    throw new Error("Deployment destination not found");
  }

  if (destination && destination.organization.slug !== organization.slug) {
    throw new Error("Deployment destination does not belong to this organization");
  }

  const launchSpec = resolveDeploymentRunLaunchSpec({
    blueprint,
    destination
  });
  const initialTimeline = buildInitialTimeline(blueprint);
  const now = new Date();
  const initialStatus = input.payload.executeNow ? DeploymentRunStatus.preparing : DeploymentRunStatus.queued;
  const timeline = updateTimelineForStatus({
    timeline: initialTimeline,
    nextStatus: initialStatus,
    previousStatus: DeploymentRunStatus.queued,
    now
  });
  const currentStep = getCurrentStepLabel(initialStatus, timeline);
  const destinationSnapshot = getSerializableDestinationSnapshot(destination);

  const created = await prisma.$transaction(async (tx) => {
    const run = await tx.deploymentRun.create({
      data: {
        title: buildRunTitle(blueprint, destination, launchSpec.adapterLabel),
        status: initialStatus,
        adapterLabel: launchSpec.adapterLabel,
        stackApiPath: blueprint.apiPath,
        launchCommand: launchSpec.launchCommand,
        commandPreview: launchSpec.commandPreview,
        summary: input.payload.executeNow
          ? `Tracked deployment started by ${actor.name}.`
          : launchSpec.summary,
        modelSlug: blueprint.model.slug,
        modelPresetId: blueprint.model.presetId,
        skillSlug: blueprint.skill?.slug ?? null,
        skillPresetId: blueprint.skill?.presetId ?? null,
        destinationId: destination?.id ?? null,
        destinationSnapshot: destinationSnapshot ? JSON.stringify(destinationSnapshot) : null,
        requestedById: actor.id,
        organizationId: organization.id,
        currentStep,
        healthStatus: getHealthStatusForRun(initialStatus, destinationSnapshot),
        stepTimelineJson: stringifyTimeline(timeline),
        startedAt: input.payload.executeNow ? now : null,
        lastHeartbeatAt: input.payload.executeNow ? now : null
      },
      include: deploymentRunInclude
    });

    await syncDestinationForRunStatus(tx, {
      destinationId: destination?.id,
      runId: run.id,
      runTitle: run.title,
      nextStatus: initialStatus,
      now
    });

    return run;
  });

  return serializeDeploymentRun(created);
}

export async function updateDeploymentRun(input: {
  runId: string;
  actorId: string;
  payload: DeploymentRunUpdateInput;
}) {
  const [actor, run] = await Promise.all([
    getUserById(input.actorId),
    prisma.deploymentRun.findUnique({
      where: {
        id: input.runId
      },
      include: deploymentRunInclude
    })
  ]);

  if (!actor) {
    throw new Error("Actor not found");
  }

  if (!run) {
    throw new Error("Deployment run not found");
  }

  const allowedStatuses = getAllowedStatuses(run.status);

  if (!allowedStatuses.includes(input.payload.status)) {
    throw new Error(`Cannot move deployment run from ${run.status} to ${input.payload.status}`);
  }

  const now = new Date();
  const isStatusChange = run.status !== input.payload.status;
  const nextFailureCategory =
    input.payload.status === DeploymentRunStatus.failed
      ? input.payload.failureCategory ?? run.failureCategory ?? inferFailureCategory(run.status)
      : input.payload.status === DeploymentRunStatus.canceled
        ? run.failureCategory ?? DeploymentFailureCategory.canceled
        : null;
  const nextSummary =
    input.payload.summary ?? (isStatusChange ? buildAutoSummary(input.payload.status, actor.name) : run.summary ?? undefined);
  const currentTimeline = parseTimelineJson(run.stepTimelineJson);
  let fallbackTimeline = currentTimeline;

  if (!fallbackTimeline.length) {
    const blueprint = await getDeploymentStackBlueprint({
      modelSlug: run.modelSlug,
      modelPresetId: run.modelPresetId,
      skillSlug: run.skillSlug ?? undefined,
      skillPresetId: run.skillPresetId ?? undefined
    });

    if (!blueprint) {
      throw new Error("Deployment stack blueprint not found");
    }

    fallbackTimeline = buildInitialTimeline(blueprint, run.rollbackOfRunId ? "rollback" : "deploy");
  }
  const nextTimeline = updateTimelineForStatus({
    timeline: fallbackTimeline,
    nextStatus: input.payload.status,
    previousStatus: run.status,
    now,
    failureCategory: nextFailureCategory
  });
  const destinationSnapshot = parseDestinationSnapshot(run.destinationSnapshot);
  const nextCurrentStep = getCurrentStepLabel(input.payload.status, nextTimeline);

  const updated = await prisma.$transaction(async (tx) => {
    const nextRun = await tx.deploymentRun.update({
      where: {
        id: run.id
      },
      data: {
        status: input.payload.status,
        summary: nextSummary ?? null,
        logExcerpt: input.payload.logExcerpt ?? run.logExcerpt,
        currentStep: nextCurrentStep,
        failureCategory: nextFailureCategory,
        healthStatus: getHealthStatusForRun(input.payload.status, destinationSnapshot),
        stepTimelineJson: stringifyTimeline(nextTimeline),
        startedAt:
          (input.payload.status === DeploymentRunStatus.preparing ||
            input.payload.status === DeploymentRunStatus.running ||
            input.payload.status === DeploymentRunStatus.rollback_running) && !run.startedAt
            ? now
            : run.startedAt,
        finishedAt:
          input.payload.status === DeploymentRunStatus.succeeded ||
          input.payload.status === DeploymentRunStatus.failed ||
          input.payload.status === DeploymentRunStatus.canceled ||
          input.payload.status === DeploymentRunStatus.rolled_back
            ? run.finishedAt ?? now
            : run.finishedAt,
        lastHeartbeatAt:
          input.payload.status === DeploymentRunStatus.preparing ||
          input.payload.status === DeploymentRunStatus.running ||
          input.payload.status === DeploymentRunStatus.verifying ||
          input.payload.status === DeploymentRunStatus.rollback_running ||
          run.status === DeploymentRunStatus.running
            ? now
            : run.lastHeartbeatAt
      },
      include: deploymentRunInclude
    });

    await syncDestinationForRunStatus(tx, {
      destinationId: run.destinationId,
      runId: nextRun.id,
      runTitle: nextRun.title,
      nextStatus: input.payload.status,
      now
    });

    return nextRun;
  });

  return serializeDeploymentRun(updated);
}

export async function rollbackDeploymentRun(input: {
  runId: string;
  actorId: string;
}) {
  const [actor, sourceRun] = await Promise.all([
    getUserById(input.actorId),
    prisma.deploymentRun.findUnique({
      where: { id: input.runId },
      include: deploymentRunInclude
    })
  ]);

  if (!actor) {
    throw new Error("Actor not found");
  }

  if (!sourceRun) {
    throw new Error("Deployment run not found");
  }

  if (!sourceRun.destinationId) {
    throw new Error("Rollback requires a saved deployment destination");
  }

  const [destination, rollbackSource] = await Promise.all([
    getDeploymentDestinationById(sourceRun.destinationId),
    prisma.deploymentRun.findFirst({
      where: {
        organizationId: sourceRun.organizationId,
        destinationId: sourceRun.destinationId,
        id: {
          not: sourceRun.id
        },
        status: {
          in: [DeploymentRunStatus.succeeded, DeploymentRunStatus.rolled_back]
        }
      },
      orderBy: [{ finishedAt: "desc" }, { updatedAt: "desc" }],
      include: deploymentRunInclude
    })
  ]);

  if (!destination) {
    throw new Error("Deployment destination not found");
  }

  if (!rollbackSource) {
    throw new Error("No healthy deployment revision is available for rollback yet");
  }

  const blueprint = await getDeploymentStackBlueprint({
    modelSlug: rollbackSource.modelSlug,
    modelPresetId: rollbackSource.modelPresetId,
    skillSlug: rollbackSource.skillSlug ?? undefined,
    skillPresetId: rollbackSource.skillPresetId ?? undefined
  });

  if (!blueprint) {
    throw new Error("Rollback blueprint could not be reconstructed");
  }

  const launchSpec = resolveDeploymentRunLaunchSpec({
    blueprint,
    destination
  });
  const now = new Date();
  const timeline = updateTimelineForStatus({
    timeline: buildInitialTimeline(blueprint, "rollback"),
    nextStatus: DeploymentRunStatus.rollback_running,
    previousStatus: DeploymentRunStatus.queued,
    now,
    failureCategory: DeploymentFailureCategory.rollback
  });
  const currentStep = getCurrentStepLabel(DeploymentRunStatus.rollback_running, timeline);
  const destinationSnapshot = getSerializableDestinationSnapshot(destination);

  const created = await prisma.$transaction(async (tx) => {
    const run = await tx.deploymentRun.create({
      data: {
        title: `Restore ${rollbackSource.title}`,
        status: DeploymentRunStatus.rollback_running,
        adapterLabel: launchSpec.adapterLabel,
        stackApiPath: blueprint.apiPath,
        launchCommand: launchSpec.launchCommand,
        commandPreview: launchSpec.commandPreview,
        summary: `Rollback initiated by ${actor.name} after ${sourceRun.title}. Restoring ${rollbackSource.title}.`,
        modelSlug: blueprint.model.slug,
        modelPresetId: blueprint.model.presetId,
        skillSlug: blueprint.skill?.slug ?? null,
        skillPresetId: blueprint.skill?.presetId ?? null,
        destinationId: destination.id,
        destinationSnapshot: destinationSnapshot ? JSON.stringify(destinationSnapshot) : null,
        requestedById: actor.id,
        organizationId: sourceRun.organizationId,
        currentStep,
        healthStatus: DeploymentHealthState.drifted,
        stepTimelineJson: stringifyTimeline(timeline),
        rollbackOfRunId: sourceRun.id,
        startedAt: now,
        lastHeartbeatAt: now
      },
      include: deploymentRunInclude
    });

    await syncDestinationForRunStatus(tx, {
      destinationId: destination.id,
      runId: run.id,
      runTitle: rollbackSource.title,
      nextStatus: DeploymentRunStatus.rollback_running,
      now
    });

    return run;
  });

  return serializeDeploymentRun(created);
}

export function getDeploymentRunStatusLabel(status: DeploymentRunStatus | string) {
  switch (status) {
    case DeploymentRunStatus.queued:
    case "queued":
      return "Queued";
    case DeploymentRunStatus.preparing:
    case "preparing":
      return "Preparing";
    case DeploymentRunStatus.running:
    case "running":
      return "Running";
    case DeploymentRunStatus.verifying:
    case "verifying":
      return "Verifying";
    case DeploymentRunStatus.succeeded:
    case "succeeded":
      return "Succeeded";
    case DeploymentRunStatus.failed:
    case "failed":
      return "Failed";
    case DeploymentRunStatus.canceled:
    case "canceled":
      return "Canceled";
    case DeploymentRunStatus.rollback_running:
    case "rollback_running":
      return "Rollback running";
    case DeploymentRunStatus.rolled_back:
    case "rolled_back":
      return "Rolled back";
    default:
      return status.replaceAll("_", " ");
  }
}

export function getDeploymentHealthStatusLabel(status: DeploymentHealthState | string) {
  switch (status) {
    case DeploymentHealthState.unknown:
    case "unknown":
      return "Unknown";
    case DeploymentHealthState.healthy:
    case "healthy":
      return "Healthy";
    case DeploymentHealthState.degraded:
    case "degraded":
      return "Degraded";
    case DeploymentHealthState.unhealthy:
    case "unhealthy":
      return "Unhealthy";
    case DeploymentHealthState.drifted:
    case "drifted":
      return "Drifted";
    default:
      return status.replaceAll("_", " ");
  }
}

export function getDeploymentFailureCategoryLabel(status: DeploymentFailureCategory | string) {
  switch (status) {
    case DeploymentFailureCategory.credentials_error:
    case "credentials_error":
      return "Credentials error";
    case DeploymentFailureCategory.network_error:
    case "network_error":
      return "Network error";
    case DeploymentFailureCategory.artifact_missing:
    case "artifact_missing":
      return "Artifact missing";
    case DeploymentFailureCategory.env_invalid:
    case "env_invalid":
      return "Environment invalid";
    case DeploymentFailureCategory.remote_dependency_missing:
    case "remote_dependency_missing":
      return "Remote dependency missing";
    case DeploymentFailureCategory.bootstrap_failed:
    case "bootstrap_failed":
      return "Bootstrap failed";
    case DeploymentFailureCategory.healthcheck_failed:
    case "healthcheck_failed":
      return "Healthcheck failed";
    case DeploymentFailureCategory.verification_failed:
    case "verification_failed":
      return "Verification failed";
    case DeploymentFailureCategory.canceled:
    case "canceled":
      return "Canceled";
    case DeploymentFailureCategory.rollback:
    case "rollback":
      return "Rollback failed";
    default:
      return status.replaceAll("_", " ");
  }
}
