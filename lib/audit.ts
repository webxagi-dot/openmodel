import "server-only";

import { Prisma } from "@/generated/prisma/sqlite";

import { prisma } from "@/lib/prisma";

const auditEventInclude = {
  actor: {
    select: {
      id: true,
      name: true,
      email: true,
      title: true,
      role: true
    }
  },
  organization: {
    select: {
      id: true,
      slug: true,
      name: true
    }
  }
} satisfies Prisma.AuditEventInclude;

export type AuditEventRecord = Prisma.AuditEventGetPayload<{
  include: typeof auditEventInclude;
}>;

export type ListAuditEventsInput = {
  limit?: number;
  skip?: number;
  action?: string;
  category?: string;
  organizationSlug?: string;
  organizationId?: string;
  actorId?: string;
  requestId?: string;
  before?: Date;
  maxLimit?: number;
};

type AuditEventInput = {
  action: string;
  category: string;
  summary: string;
  targetType?: string;
  targetId?: string;
  targetLabel?: string;
  actorId?: string;
  organizationId?: string;
  ipAddress?: string;
  userAgent?: string;
  requestId?: string;
  metadata?: Record<string, unknown>;
};

function normalizeLimit(limit?: number, options: { fallback?: number; max?: number } = {}) {
  const fallback = options.fallback ?? 100;
  const max = options.max ?? 200;

  if (!limit || !Number.isFinite(limit)) {
    return fallback;
  }

  return Math.max(1, Math.min(max, Math.floor(limit)));
}

function normalizeSkip(skip?: number) {
  if (!skip || !Number.isFinite(skip)) {
    return 0;
  }

  return Math.max(0, Math.floor(skip));
}

function serializeMetadata(metadata?: Record<string, unknown>) {
  if (!metadata || Object.keys(metadata).length === 0) {
    return undefined;
  }

  return JSON.stringify(metadata);
}

function buildAuditEventWhere(input: Omit<ListAuditEventsInput, "limit" | "skip" | "maxLimit"> = {}) {
  return {
    action: input.action || undefined,
    category: input.category || undefined,
    actorId: input.actorId || undefined,
    requestId: input.requestId || undefined,
    organizationId: input.organizationId || undefined,
    createdAt: input.before
      ? {
          lt: input.before
        }
      : undefined,
    ...(input.organizationSlug
      ? {
          organization: {
            slug: input.organizationSlug
          }
        }
      : {})
  } satisfies Prisma.AuditEventWhereInput;
}

export function parseAuditMetadata(metadataJson?: string | null) {
  if (!metadataJson) {
    return null;
  }

  try {
    const parsed = JSON.parse(metadataJson) as Record<string, unknown>;
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}

export function getAuditRequestContext(request: Request) {
  const forwardedFor = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const realIp = request.headers.get("x-real-ip")?.trim();
  const connectingIp = request.headers.get("cf-connecting-ip")?.trim();
  const userAgent = request.headers.get("user-agent")?.trim();
  const requestId = request.headers.get("x-request-id")?.trim();

  return {
    ipAddress: forwardedFor || realIp || connectingIp || undefined,
    userAgent: userAgent ? userAgent.slice(0, 240) : undefined,
    requestId: requestId || undefined
  };
}

export function getAuditRetentionDays() {
  const parsed = Number(process.env.AUDIT_RETENTION_DAYS);

  if (!Number.isFinite(parsed)) {
    return 90;
  }

  return Math.max(7, Math.min(3650, Math.floor(parsed)));
}

export function getAuditRetentionCutoff(retentionDays = getAuditRetentionDays()) {
  return new Date(Date.now() - retentionDays * 24 * 60 * 60 * 1000);
}

export async function createAuditEvent(input: AuditEventInput) {
  return prisma.auditEvent.create({
    data: {
      action: input.action,
      category: input.category,
      summary: input.summary,
      targetType: input.targetType,
      targetId: input.targetId,
      targetLabel: input.targetLabel,
      actorId: input.actorId,
      organizationId: input.organizationId,
      ipAddress: input.ipAddress,
      userAgent: input.userAgent,
      requestId: input.requestId,
      metadataJson: serializeMetadata(input.metadata)
    },
    include: auditEventInclude
  });
}

export async function recordAuditEventSafely(input: AuditEventInput) {
  try {
    return await createAuditEvent(input);
  } catch {
    return null;
  }
}

export async function listAuditEvents(input: ListAuditEventsInput = {}) {
  return prisma.auditEvent.findMany({
    where: buildAuditEventWhere(input),
    include: auditEventInclude,
    orderBy: {
      createdAt: "desc"
    },
    skip: normalizeSkip(input.skip),
    take: normalizeLimit(input.limit, {
      fallback: 100,
      max: input.maxLimit ?? 200
    })
  });
}

export async function countAuditEvents(input: Omit<ListAuditEventsInput, "limit" | "skip" | "maxLimit"> = {}) {
  return prisma.auditEvent.count({
    where: buildAuditEventWhere(input)
  });
}

export async function pruneAuditEvents(input: {
  retentionDays?: number;
  organizationId?: string;
}) {
  const retentionDays = input.retentionDays ?? getAuditRetentionDays();
  const cutoff = getAuditRetentionCutoff(retentionDays);

  const deleted = await prisma.auditEvent.deleteMany({
    where: buildAuditEventWhere({
      organizationId: input.organizationId,
      before: cutoff
    })
  });

  return {
    retentionDays,
    cutoff,
    deletedCount: deleted.count
  };
}

export async function getAuditEventSummary(windowHours = 24) {
  const since = new Date(Date.now() - windowHours * 60 * 60 * 1000);

  const [total, auth, submissions, ops, community] = await Promise.all([
    prisma.auditEvent.count({ where: { createdAt: { gte: since } } }),
    prisma.auditEvent.count({ where: { category: "auth", createdAt: { gte: since } } }),
    prisma.auditEvent.count({ where: { category: "submission", createdAt: { gte: since } } }),
    prisma.auditEvent.count({ where: { category: "ops", createdAt: { gte: since } } }),
    prisma.auditEvent.count({ where: { category: "community", createdAt: { gte: since } } })
  ]);

  return {
    windowHours,
    total,
    auth,
    submissions,
    ops,
    community
  };
}
