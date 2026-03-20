import "server-only";

export type RateLimitInput = {
  key: string;
  limit: number;
  windowMs: number;
};

export type RateLimitResult = {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetAt: number;
  retryAfterMs: number;
};

export type RateLimitProviderName = "memory";

export type RateLimitProviderDescriptor = {
  name: RateLimitProviderName;
  shared: boolean;
};

export interface RateLimitProvider {
  readonly descriptor: RateLimitProviderDescriptor;
  consume(input: RateLimitInput): Promise<RateLimitResult>;
}

type RateLimitBucket = {
  count: number;
  resetAt: number;
};

declare global {
  var rateLimitStore: Map<string, RateLimitBucket> | undefined;
  var rateLimitProvider: RateLimitProvider | undefined;
}

const SUPPORTED_RATE_LIMIT_PROVIDERS = new Set<RateLimitProviderName>(["memory"]);
const rateLimitStore = global.rateLimitStore || new Map<string, RateLimitBucket>();

if (process.env.NODE_ENV !== "production") {
  global.rateLimitStore = rateLimitStore;
}

function cleanupExpiredBuckets(now: number) {
  for (const [key, bucket] of rateLimitStore.entries()) {
    if (bucket.resetAt <= now) {
      rateLimitStore.delete(key);
    }
  }
}

class MemoryRateLimitProvider implements RateLimitProvider {
  readonly descriptor: RateLimitProviderDescriptor = {
    name: "memory",
    shared: false
  };

  async consume(input: RateLimitInput): Promise<RateLimitResult> {
    const now = Date.now();

    cleanupExpiredBuckets(now);

    const existing = rateLimitStore.get(input.key);

    if (!existing || existing.resetAt <= now) {
      rateLimitStore.set(input.key, {
        count: 1,
        resetAt: now + input.windowMs
      });

      return {
        allowed: true,
        limit: input.limit,
        remaining: Math.max(0, input.limit - 1),
        resetAt: now + input.windowMs,
        retryAfterMs: input.windowMs
      };
    }

    if (existing.count >= input.limit) {
      return {
        allowed: false,
        limit: input.limit,
        remaining: 0,
        resetAt: existing.resetAt,
        retryAfterMs: existing.resetAt - now
      };
    }

    existing.count += 1;
    rateLimitStore.set(input.key, existing);

    return {
      allowed: true,
      limit: input.limit,
      remaining: Math.max(0, input.limit - existing.count),
      resetAt: existing.resetAt,
      retryAfterMs: existing.resetAt - now
    };
  }
}

export function getClientAddress(request: Request) {
  return (
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip")?.trim() ||
    request.headers.get("cf-connecting-ip")?.trim() ||
    "anonymous"
  );
}

export function buildRateLimitKey(input: {
  scope: string;
  request: Request;
  userId?: string | null;
  extra?: string | null;
}) {
  const actorKey = input.userId || getClientAddress(input.request);

  return [input.scope, actorKey, input.extra?.trim().toLowerCase()].filter(Boolean).join(":");
}

function normalizeRateLimitProviderName(value?: string | null): RateLimitProviderName | null {
  const normalized = value?.trim().toLowerCase();

  if (!normalized) {
    return "memory";
  }

  if (normalized === "local" || normalized === "in-memory") {
    return "memory";
  }

  if (SUPPORTED_RATE_LIMIT_PROVIDERS.has(normalized as RateLimitProviderName)) {
    return normalized as RateLimitProviderName;
  }

  return null;
}

export function getConfiguredRateLimitProviderName() {
  return normalizeRateLimitProviderName(process.env.OMH_RATE_LIMIT_PROVIDER);
}

export function getRateLimitProviderDescriptor(): RateLimitProviderDescriptor {
  return resolveRateLimitProvider().descriptor;
}

function createRateLimitProvider(name: RateLimitProviderName): RateLimitProvider {
  switch (name) {
    case "memory":
      return new MemoryRateLimitProvider();
    default:
      throw new Error(`Unsupported rate limit provider: ${name}`);
  }
}

function resolveRateLimitProvider() {
  const configuredProvider = getConfiguredRateLimitProviderName();

  if (!configuredProvider) {
    throw new Error(
      `Unsupported OMH_RATE_LIMIT_PROVIDER: ${process.env.OMH_RATE_LIMIT_PROVIDER}. Supported providers: memory.`
    );
  }

  if (global.rateLimitProvider?.descriptor.name === configuredProvider) {
    return global.rateLimitProvider;
  }

  const provider = createRateLimitProvider(configuredProvider);
  global.rateLimitProvider = provider;

  return provider;
}

export async function enforceRateLimit(input: RateLimitInput): Promise<RateLimitResult> {
  return resolveRateLimitProvider().consume(input);
}

export function createRateLimitHeaders(result: RateLimitResult) {
  const retryAfterSeconds = Math.max(1, Math.ceil(result.retryAfterMs / 1000));

  return {
    "Retry-After": String(retryAfterSeconds),
    "X-RateLimit-Limit": String(result.limit),
    "X-RateLimit-Remaining": String(result.remaining),
    "X-RateLimit-Reset": String(Math.ceil(result.resetAt / 1000))
  };
}
