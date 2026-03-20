import { randomBytes } from "crypto";

import { OrganizationInviteStatus, Prisma, UserRole } from "@/generated/prisma/sqlite";

import { getUserById } from "@/lib/auth";
import { createUserNotifications } from "@/lib/notifications";
import { prisma } from "@/lib/prisma";
import type {
  OrganizationInviteCreateInput,
  OrganizationInviteUpdateInput
} from "@/lib/validation";

const inviteInclude = {
  organization: {
    select: {
      id: true,
      slug: true,
      name: true
    }
  },
  invitedBy: {
    select: {
      id: true,
      name: true,
      email: true,
      title: true
    }
  }
} satisfies Prisma.OrganizationInviteInclude;

export type OrganizationInviteRecord = Prisma.OrganizationInviteGetPayload<{
  include: typeof inviteInclude;
}>;

export type InviteDisplayStatus = OrganizationInviteStatus | "expired";

function getInviteEffectiveStatus(invite: {
  status: OrganizationInviteStatus;
  expiresAt: Date;
}) {
  if (invite.status === OrganizationInviteStatus.pending && invite.expiresAt.getTime() <= Date.now()) {
    return "expired" as const;
  }

  return invite.status;
}

async function listOrganizationAdminUserIds(organizationId: string, excludeUserId?: string) {
  const members = await prisma.user.findMany({
    where: {
      organizationId,
      role: UserRole.org_admin,
      id: excludeUserId
        ? {
            not: excludeUserId
          }
        : undefined
    },
    select: {
      id: true
    }
  });

  return members.map((member) => member.id);
}

export async function listWorkspaceInvites(organizationSlug: string) {
  const invites = await prisma.organizationInvite.findMany({
    where: {
      organization: {
        slug: organizationSlug
      }
    },
    include: inviteInclude,
    orderBy: [{ status: "asc" }, { createdAt: "desc" }]
  });

  return invites.map((invite) => ({
    ...invite,
    effectiveStatus: getInviteEffectiveStatus(invite)
  }));
}

export async function createWorkspaceInvite(input: {
  organizationSlug: string;
  invitedById: string;
  payload: OrganizationInviteCreateInput;
}) {
  const actor = await getUserById(input.invitedById);

  if (!actor) {
    throw new Error("Actor not found");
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
    throw new Error("Workspace not found");
  }

  const existingPendingInvite = await prisma.organizationInvite.findFirst({
    where: {
      organizationId: organization.id,
      email: input.payload.email,
      status: OrganizationInviteStatus.pending,
      expiresAt: {
        gt: new Date()
      }
    },
    select: {
      id: true
    }
  });

  if (existingPendingInvite) {
    throw new Error("An active invite already exists for this email");
  }

  const invite = await prisma.organizationInvite.create({
    data: {
      token: randomBytes(18).toString("hex"),
      email: input.payload.email,
      name: input.payload.name,
      title: input.payload.title,
      note: input.payload.note,
      expiresAt: new Date(Date.now() + input.payload.expiresInDays * 24 * 60 * 60 * 1000),
      organizationId: organization.id,
      invitedById: actor.id
    },
    include: inviteInclude
  });

  const memberUserIds = await listOrganizationAdminUserIds(organization.id, actor.id);
  await createUserNotifications({
    userIds: memberUserIds,
    title: `Workspace invite created for ${invite.email}`,
    body: `${actor.name} invited a new workspace operator to ${organization.name}.`,
    eventType: "workspace_invite_created",
    level: "info",
    actionUrl: `/workspaces/${organization.slug}`,
    organizationId: organization.id
  });

  return {
    ...invite,
    effectiveStatus: getInviteEffectiveStatus(invite)
  };
}

export async function updateWorkspaceInvite(input: {
  inviteId: string;
  actorId: string;
  payload: OrganizationInviteUpdateInput;
}) {
  const actor = await getUserById(input.actorId);

  if (!actor) {
    throw new Error("Actor not found");
  }

  const invite = await prisma.organizationInvite.findUnique({
    where: {
      id: input.inviteId
    },
    include: inviteInclude
  });

  if (!invite) {
    throw new Error("Invite not found");
  }

  if (invite.status !== OrganizationInviteStatus.pending) {
    throw new Error("Only pending invites can be updated");
  }

  const updated = await prisma.organizationInvite.update({
    where: {
      id: invite.id
    },
    data: {
      status: OrganizationInviteStatus.revoked
    },
    include: inviteInclude
  });

  const memberUserIds = await listOrganizationAdminUserIds(invite.organization.id, actor.id);
  await createUserNotifications({
    userIds: memberUserIds,
    title: `Workspace invite revoked for ${invite.email}`,
    body: `${actor.name} revoked a pending workspace invite in ${invite.organization.name}.`,
    eventType: "workspace_invite_revoked",
    level: "warning",
    actionUrl: `/workspaces/${invite.organization.slug}`,
    organizationId: invite.organization.id
  });

  return {
    ...updated,
    effectiveStatus: getInviteEffectiveStatus(updated)
  };
}

export function getInviteStatusLabel(status: InviteDisplayStatus) {
  switch (status) {
    case "pending":
      return "Pending";
    case "accepted":
      return "Accepted";
    case "revoked":
      return "Revoked";
    case "expired":
      return "Expired";
  }
}
