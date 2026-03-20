import { BackgroundJobType } from "@/generated/prisma/sqlite";

import { z } from "zod";

const jobPayloadBaseSchema = z.object({
  organizationSlug: z.string().trim().min(1).max(120).optional().transform((value) => value || undefined)
});

const jobPayloadSchemas = {
  [BackgroundJobType.reminder_sweep]: jobPayloadBaseSchema,
  [BackgroundJobType.artifact_reconcile]: jobPayloadBaseSchema,
  [BackgroundJobType.identity_provider_audit]: jobPayloadBaseSchema,
  [BackgroundJobType.audit_retention]: jobPayloadBaseSchema
} satisfies Record<BackgroundJobType, typeof jobPayloadBaseSchema>;

const jobRuntimePolicies = {
  [BackgroundJobType.reminder_sweep]: {
    maxAttempts: 3,
    timeoutMs: 60_000,
    retryBaseDelayMs: 30_000,
    retryMaxDelayMs: 15 * 60_000,
    staleAfterMs: 5 * 60_000
  },
  [BackgroundJobType.artifact_reconcile]: {
    maxAttempts: 2,
    timeoutMs: 5 * 60_000,
    retryBaseDelayMs: 60_000,
    retryMaxDelayMs: 30 * 60_000,
    staleAfterMs: 15 * 60_000
  },
  [BackgroundJobType.identity_provider_audit]: {
    maxAttempts: 3,
    timeoutMs: 30_000,
    retryBaseDelayMs: 30_000,
    retryMaxDelayMs: 10 * 60_000,
    staleAfterMs: 5 * 60_000
  },
  [BackgroundJobType.audit_retention]: {
    maxAttempts: 2,
    timeoutMs: 2 * 60_000,
    retryBaseDelayMs: 60_000,
    retryMaxDelayMs: 30 * 60_000,
    staleAfterMs: 10 * 60_000
  }
} satisfies Record<BackgroundJobType, {
  maxAttempts: number;
  timeoutMs: number;
  retryBaseDelayMs: number;
  retryMaxDelayMs: number;
  staleAfterMs: number;
}>;

const MAX_JOB_RESULT_SUMMARY_LENGTH = 240;
const MAX_JOB_ERROR_SUMMARY_LENGTH = 240;

export type BackgroundJobPayload = z.infer<typeof jobPayloadBaseSchema>;
export type BackgroundJobRuntimePolicy = (typeof jobRuntimePolicies)[BackgroundJobType];

export class BackgroundJobTimeoutError extends Error {
  readonly timeoutMs: number;

  constructor(jobType: BackgroundJobType, timeoutMs: number) {
    super(`${jobType.replaceAll("_", " ")} exceeded timeout after ${Math.ceil(timeoutMs / 1000)}s`);
    this.name = "BackgroundJobTimeoutError";
    this.timeoutMs = timeoutMs;
  }
}

export function getBackgroundJobRuntimePolicy(jobType: BackgroundJobType): BackgroundJobRuntimePolicy {
  return jobRuntimePolicies[jobType];
}

export function parseBackgroundJobPayload(jobType: BackgroundJobType, payload?: string | null) {
  const searchParams = new URLSearchParams(payload || "");
  return jobPayloadSchemas[jobType].parse(Object.fromEntries(searchParams.entries()));
}

export function serializeBackgroundJobPayload(jobType: BackgroundJobType, payload: Partial<BackgroundJobPayload> = {}) {
  const parsed = jobPayloadSchemas[jobType].parse(payload);
  const searchParams = new URLSearchParams();

  if (parsed.organizationSlug) {
    searchParams.set("organizationSlug", parsed.organizationSlug);
  }

  const serialized = searchParams.toString();
  return serialized || undefined;
}

export function computeBackgroundJobRetryDelayMs(jobType: BackgroundJobType, attemptNumber: number) {
  const policy = getBackgroundJobRuntimePolicy(jobType);
  const exponent = Math.max(0, attemptNumber - 1);
  return Math.min(policy.retryBaseDelayMs * 2 ** exponent, policy.retryMaxDelayMs);
}

export function formatBackgroundJobResultSummary(value: string) {
  const normalized = value.replace(/\s+/g, " ").trim();

  if (!normalized) {
    return "Completed";
  }

  return normalized.slice(0, MAX_JOB_RESULT_SUMMARY_LENGTH);
}

export function formatBackgroundJobErrorSummary(error: unknown) {
  const raw = error instanceof Error ? error.message : String(error || "Unknown job failure");
  const normalized = raw.replace(/\s+/g, " ").trim() || "Unknown job failure";
  return normalized.slice(0, MAX_JOB_ERROR_SUMMARY_LENGTH);
}

export function formatBackgroundJobRetrySummary(input: {
  attemptNumber: number;
  maxAttempts: number;
  retryAt: Date;
  reason: string;
}) {
  return `Retry ${input.attemptNumber}/${input.maxAttempts} scheduled for ${input.retryAt.toISOString()} · ${input.reason}`;
}

export function formatBackgroundJobStaleSummary(input: {
  attemptNumber: number;
  maxAttempts: number;
  startedAt: Date;
  staleAfterMs: number;
}) {
  return [
    `Recovered stale running job from ${input.startedAt.toISOString()}`,
    `attempt ${input.attemptNumber}/${input.maxAttempts}`,
    `stale threshold ${Math.ceil(input.staleAfterMs / 1000)}s`
  ].join(" · ");
}

export function isBackgroundJobTimeoutError(error: unknown): error is BackgroundJobTimeoutError {
  return error instanceof BackgroundJobTimeoutError;
}

export function assertBackgroundJobSignalNotAborted(signal?: AbortSignal | null) {
  if (!signal?.aborted) {
    return;
  }

  const reason = signal.reason;

  if (reason instanceof Error) {
    throw reason;
  }

  throw new Error(String(reason || "Background job aborted"));
}

export async function runBackgroundJobWithTimeout<T>(
  jobType: BackgroundJobType,
  handler: (signal: AbortSignal) => Promise<T>
) {
  const policy = getBackgroundJobRuntimePolicy(jobType);
  const controller = new AbortController();
  const timer = setTimeout(() => {
    controller.abort(new BackgroundJobTimeoutError(jobType, policy.timeoutMs));
  }, policy.timeoutMs);

  try {
    const result = await handler(controller.signal);
    assertBackgroundJobSignalNotAborted(controller.signal);
    return result;
  } finally {
    clearTimeout(timer);
  }
}
