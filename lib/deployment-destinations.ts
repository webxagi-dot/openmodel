import { DeploymentDestinationKind, DeploymentHealthState, Prisma } from "@/generated/prisma/sqlite";
import { z } from "zod";

import { getUserById } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { deploymentDestinationSchema } from "@/lib/validation";

const destinationInclude = {
  organization: {
    select: {
      id: true,
      slug: true,
      name: true
    }
  },
  createdBy: {
    select: {
      id: true,
      name: true,
      email: true
    }
  },
  deploymentRuns: {
    orderBy: [{ updatedAt: "desc" }, { createdAt: "desc" }],
    take: 8,
    select: {
      id: true,
      title: true,
      status: true,
      adapterLabel: true,
      summary: true,
      modelSlug: true,
      skillSlug: true,
      updatedAt: true,
      createdAt: true,
      finishedAt: true,
      healthStatus: true,
      currentStep: true
    }
  }
} satisfies Prisma.DeploymentDestinationInclude;

type DestinationWithRelations = Prisma.DeploymentDestinationGetPayload<{
  include: typeof destinationInclude;
}>;

export type DeploymentDestinationInput = z.infer<typeof deploymentDestinationSchema>;

function serializeRunSummary(run: DestinationWithRelations["deploymentRuns"][number]) {
  return {
    id: run.id,
    title: run.title,
    status: run.status,
    adapterLabel: run.adapterLabel,
    summary: run.summary,
    modelSlug: run.modelSlug,
    skillSlug: run.skillSlug,
    healthStatus: run.healthStatus,
    currentStep: run.currentStep,
    updatedAt: run.updatedAt.toISOString(),
    createdAt: run.createdAt.toISOString(),
    finishedAt: run.finishedAt?.toISOString() ?? null
  };
}

function serializeDestination(destination: DestinationWithRelations) {
  const latestRun = destination.deploymentRuns[0] ?? null;
  const latestSuccessfulRun = destination.deploymentRuns.find((run) => run.status === "succeeded" || run.status === "rolled_back") ?? null;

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
    isPrimary: destination.isPrimary,
    healthStatus: destination.healthStatus,
    currentReleaseTitle: destination.currentReleaseTitle,
    currentRunId: destination.currentRunId,
    lastHealthyRunId: destination.lastHealthyRunId,
    lastHealthyAt: destination.lastHealthyAt?.toISOString() ?? null,
    createdAt: destination.createdAt.toISOString(),
    updatedAt: destination.updatedAt.toISOString(),
    organization: destination.organization,
    createdBy: destination.createdBy
      ? {
          id: destination.createdBy.id,
          name: destination.createdBy.name,
          email: destination.createdBy.email
        }
      : null,
    latestRun: latestRun ? serializeRunSummary(latestRun) : null,
    latestSuccessfulRun: latestSuccessfulRun ? serializeRunSummary(latestSuccessfulRun) : null
  };
}

export type DeploymentDestinationRecord = ReturnType<typeof serializeDestination>;

async function clearPrimaryDestination(organizationId: string, excludeId?: string) {
  await prisma.deploymentDestination.updateMany({
    where: {
      organizationId,
      ...(excludeId ? { NOT: { id: excludeId } } : {})
    },
    data: {
      isPrimary: false
    }
  });
}

export async function listOrganizationDeploymentDestinations(organizationSlug: string) {
  const destinations = await prisma.deploymentDestination.findMany({
    where: {
      organization: {
        slug: organizationSlug
      }
    },
    include: destinationInclude,
    orderBy: [{ isPrimary: "desc" }, { updatedAt: "desc" }, { name: "asc" }]
  });

  return destinations.map(serializeDestination);
}

export async function getDeploymentDestinationById(id: string) {
  const destination = await prisma.deploymentDestination.findUnique({
    where: { id },
    include: destinationInclude
  });

  return destination ? serializeDestination(destination) : null;
}

export async function createDeploymentDestination(input: {
  organizationSlug: string;
  actorId: string;
  payload: DeploymentDestinationInput;
}) {
  const [actor, organization, existingCount] = await Promise.all([
    getUserById(input.actorId),
    prisma.organization.findUnique({ where: { slug: input.organizationSlug } }),
    prisma.deploymentDestination.count({
      where: {
        organization: {
          slug: input.organizationSlug
        }
      }
    })
  ]);

  if (!actor) {
    throw new Error("Actor not found");
  }

  if (!organization) {
    throw new Error("Organization not found");
  }

  const shouldBePrimary = input.payload.isPrimary || existingCount === 0;

  if (shouldBePrimary) {
    await clearPrimaryDestination(organization.id);
  }

  const created = await prisma.deploymentDestination.create({
    data: {
      name: input.payload.name,
      kind: input.payload.kind,
      host: input.payload.host,
      sshPort: input.payload.sshPort,
      remoteUser: input.payload.remoteUser ?? null,
      remotePath: input.payload.remotePath,
      environment: input.payload.environment ?? null,
      region: input.payload.region ?? null,
      gpuClass: input.payload.gpuClass ?? null,
      notes: input.payload.notes ?? null,
      isPrimary: shouldBePrimary,
      healthStatus: DeploymentHealthState.unknown,
      organizationId: organization.id,
      createdById: actor.id
    },
    include: destinationInclude
  });

  return serializeDestination(created);
}

export async function updateDeploymentDestination(input: {
  destinationId: string;
  actorId: string;
  payload: DeploymentDestinationInput;
}) {
  const actor = await getUserById(input.actorId);

  if (!actor) {
    throw new Error("Actor not found");
  }

  const destination = await prisma.deploymentDestination.findUnique({
    where: { id: input.destinationId },
    include: {
      organization: {
        select: {
          id: true,
          slug: true
        }
      }
    }
  });

  if (!destination) {
    throw new Error("Destination not found");
  }

  if (input.payload.isPrimary) {
    await clearPrimaryDestination(destination.organization.id, destination.id);
  }

  const updated = await prisma.deploymentDestination.update({
    where: { id: destination.id },
    data: {
      name: input.payload.name,
      kind: input.payload.kind,
      host: input.payload.host,
      sshPort: input.payload.sshPort,
      remoteUser: input.payload.remoteUser ?? null,
      remotePath: input.payload.remotePath,
      environment: input.payload.environment ?? null,
      region: input.payload.region ?? null,
      gpuClass: input.payload.gpuClass ?? null,
      notes: input.payload.notes ?? null,
      isPrimary: input.payload.isPrimary
    },
    include: destinationInclude
  });

  if (!input.payload.isPrimary) {
    const remainingPrimary = await prisma.deploymentDestination.findFirst({
      where: {
        organizationId: destination.organization.id,
        isPrimary: true
      },
      select: { id: true }
    });

    if (!remainingPrimary) {
      await prisma.deploymentDestination.update({
        where: { id: updated.id },
        data: { isPrimary: true }
      });

      const reloaded = await prisma.deploymentDestination.findUniqueOrThrow({
        where: { id: updated.id },
        include: destinationInclude
      });

      return serializeDestination(reloaded);
    }
  }

  return serializeDestination(updated);
}

export async function deleteDeploymentDestination(input: {
  destinationId: string;
}) {
  const destination = await prisma.deploymentDestination.findUnique({
    where: { id: input.destinationId },
    include: {
      organization: {
        select: {
          id: true,
          slug: true
        }
      }
    }
  });

  if (!destination) {
    throw new Error("Destination not found");
  }

  const wasPrimary = destination.isPrimary;
  await prisma.deploymentDestination.delete({
    where: { id: destination.id }
  });

  if (wasPrimary) {
    const fallback = await prisma.deploymentDestination.findFirst({
      where: {
        organizationId: destination.organization.id
      },
      orderBy: [{ updatedAt: "desc" }, { createdAt: "desc" }]
    });

    if (fallback) {
      await prisma.deploymentDestination.update({
        where: { id: fallback.id },
        data: { isPrimary: true }
      });
    }
  }

  return { ok: true };
}

export function getDeploymentDestinationKindLabel(kind: DeploymentDestinationKind | string) {
  switch (kind) {
    case DeploymentDestinationKind.ssh:
    case "ssh":
      return "SSH handoff";
    case DeploymentDestinationKind.docker_compose:
    case "docker_compose":
      return "Docker Compose host";
    case DeploymentDestinationKind.systemd:
    case "systemd":
      return "Linux service host";
    default:
      return kind.replaceAll("_", " ");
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
