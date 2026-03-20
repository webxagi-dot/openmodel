import { randomBytes } from "crypto";

import { User, UserRole } from "@/generated/prisma/sqlite";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { verifyPassword } from "@/lib/password";
import { prisma } from "@/lib/prisma";

export const sessionCookieName = "omh_session";
const sessionDurationMs = 1000 * 60 * 60 * 24 * 30;

export type AuthUser = User & {
  organization: {
    id: string;
    slug: string;
    name: string;
  } | null;
};

export type PublicSessionUser = {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  title: string;
  organization: AuthUser["organization"];
};

export type Permission =
  | "submission.read"
  | "submission.status.update"
  | "submission.assign"
  | "submission.report.publish"
  | "submission.artifact.upload"
  | "workspace.read"
  | "workspace.manage"
  | "notification.read"
  | "job.read"
  | "job.enqueue"
  | "job.run"
  | "identity.manage"
  | "reminder.run"
  | "metrics.read";

type PermissionContext = {
  organizationSlug?: string | null;
};

const authUserInclude = {
  organization: {
    select: {
      id: true,
      slug: true,
      name: true
    }
  }
} as const;

function matchesOrganization(user: AuthUser, organizationSlug?: string | null) {
  return Boolean(organizationSlug && user.organization?.slug === organizationSlug);
}

export function serializeAuthUser(user: AuthUser | null): PublicSessionUser | null {
  if (!user) {
    return null;
  }

  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    title: user.title,
    organization: user.organization
  };
}

export async function getUserById(id?: string | null) {
  if (!id) {
    return null;
  }

  return prisma.user.findUnique({
    where: { id },
    include: authUserInclude
  });
}

export type ReviewerUser = AuthUser & { role: "reviewer" };

export function isReviewer(user: AuthUser | null): user is ReviewerUser {
  return Boolean(user && user.role === UserRole.reviewer);
}

export function hasPermission(
  user: AuthUser | null,
  permission: Permission,
  context: PermissionContext = {}
) {
  if (!user) {
    return false;
  }

  const sameOrganization = matchesOrganization(user, context.organizationSlug);

  switch (permission) {
    case "submission.read":
    case "workspace.read":
    case "notification.read":
      return user.role === UserRole.reviewer || sameOrganization;
    case "workspace.manage":
      return user.role === UserRole.org_admin && sameOrganization;
    case "submission.status.update":
    case "submission.assign":
    case "submission.report.publish":
    case "job.read":
    case "job.enqueue":
    case "job.run":
    case "identity.manage":
    case "reminder.run":
      return user.role === UserRole.reviewer;
    case "submission.artifact.upload":
      return user.role === UserRole.reviewer || sameOrganization;
    case "metrics.read":
      return user.role === UserRole.reviewer;
    default:
      return false;
  }
}

export function getPermissionSnapshot(user: AuthUser, organizationSlug?: string | null) {
  return {
    canReadSubmission: hasPermission(user, "submission.read", { organizationSlug }),
    canManageReview: hasPermission(user, "submission.status.update", { organizationSlug }),
    canAssignReviewers: hasPermission(user, "submission.assign", { organizationSlug }),
    canPublishReports: hasPermission(user, "submission.report.publish", { organizationSlug }),
    canUploadArtifacts: hasPermission(user, "submission.artifact.upload", { organizationSlug }),
    canRunReminderSweep: hasPermission(user, "reminder.run", { organizationSlug }),
    canReadWorkspace: hasPermission(user, "workspace.read", { organizationSlug }),
    canManageWorkspace: hasPermission(user, "workspace.manage", { organizationSlug }),
    canReadNotifications: hasPermission(user, "notification.read", { organizationSlug }),
    canReadJobs: hasPermission(user, "job.read"),
    canRunJobs: hasPermission(user, "job.run"),
    canManageIdentity: hasPermission(user, "identity.manage"),
    canReadMetrics: hasPermission(user, "metrics.read")
  };
}

export async function getCurrentUser() {
  const token = cookies().get(sessionCookieName)?.value;

  if (!token) {
    return null;
  }

  const session = await prisma.session.findUnique({
    where: { token },
    include: {
      user: {
        include: authUserInclude
      }
    }
  });

  if (!session) {
    return null;
  }

  if (session.expiresAt <= new Date()) {
    await prisma.session.delete({ where: { token } }).catch(() => null);
    return null;
  }

  return session.user;
}

export function getDefaultRouteForUser(user: AuthUser) {
  if (user.role === UserRole.reviewer) {
    return "/dashboard";
  }

  return user.organization?.slug ? `/workspaces/${user.organization.slug}` : "/";
}

export async function authenticateUser(email: string, password: string) {
  const user = await prisma.user.findUnique({
    where: { email },
    include: authUserInclude
  });

  if (!user || !verifyPassword(password, user.passwordHash)) {
    return null;
  }

  return user;
}

export async function createSessionForUser(userId: string) {
  const token = randomBytes(24).toString("hex");
  const expiresAt = new Date(Date.now() + sessionDurationMs);

  await prisma.session.create({
    data: {
      token,
      expiresAt,
      userId
    }
  });

  return { token, expiresAt };
}

export async function deleteSessionByToken(token?: string | null) {
  if (!token) {
    return;
  }

  await prisma.session.deleteMany({
    where: { token }
  });
}

export async function requireUser() {
  const user = await getCurrentUser();

  if (!user) {
    redirect("/login");
  }

  return user;
}

export async function requireReviewer() {
  const user = await requireUser();

  if (!hasPermission(user, "submission.status.update")) {
    redirect("/access-denied");
  }

  return user;
}

export function canAccessOrganization(user: AuthUser, organizationSlug: string) {
  return hasPermission(user, "workspace.read", { organizationSlug });
}

export function canAccessSubmission(user: AuthUser, organizationSlug: string) {
  return hasPermission(user, "submission.read", { organizationSlug });
}

export async function requireOrganizationAccess(organizationSlug: string) {
  const user = await requireUser();

  if (!canAccessOrganization(user, organizationSlug)) {
    redirect("/access-denied");
  }

  return user;
}

export async function listReviewerUsers() {
  return prisma.user.findMany({
    where: { role: UserRole.reviewer },
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      email: true,
      title: true
    }
  });
}

export async function listOrganizationUsers() {
  return prisma.user.findMany({
    where: { role: UserRole.org_admin },
    orderBy: { name: "asc" },
    include: authUserInclude
  });
}

export async function listDemoCredentials() {
  const users = await prisma.user.findMany({
    orderBy: [{ role: "asc" }, { name: "asc" }],
    include: authUserInclude
  });

  return users.map((user) => ({
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    title: user.title,
    organizationSlug: user.organization?.slug,
    passwordHint: user.role === UserRole.reviewer ? "reviewer123" : "orgadmin123"
  }));
}
