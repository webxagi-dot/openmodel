import "server-only";

export type LogLevel = "debug" | "info" | "warn" | "error";

type LogFields = Record<string, unknown>;

type ApiRequestLogInput = {
  route: string;
  method: string;
  status: number;
  durationMs: number;
  requestId?: string;
  actorId?: string;
  organizationId?: string;
  organizationSlug?: string;
  result?: string;
  error?: string;
};

const logLevelOrder: Record<LogLevel, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40
};

function normalizeLogLevel(value?: string | null): LogLevel {
  switch (value?.trim().toLowerCase()) {
    case "debug":
      return "debug";
    case "info":
      return "info";
    case "warn":
      return "warn";
    case "error":
      return "error";
    default:
      return "info";
  }
}

function shouldLog(level: LogLevel) {
  const currentLevel = normalizeLogLevel(process.env.LOG_LEVEL);
  return logLevelOrder[level] >= logLevelOrder[currentLevel];
}

function sanitizeValue(value: unknown): unknown {
  if (value === undefined) {
    return undefined;
  }

  if (value === null || typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
    return value;
  }

  if (typeof value === "bigint") {
    return value.toString();
  }

  if (value instanceof Date) {
    return value.toISOString();
  }

  if (value instanceof Error) {
    return {
      name: value.name,
      message: value.message,
      ...(value.stack ? { stack: value.stack } : {})
    };
  }

  if (Array.isArray(value)) {
    return value.map((item) => sanitizeValue(item));
  }

  if (typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value)
        .map(([key, nestedValue]) => [key, sanitizeValue(nestedValue)] as const)
        .filter(([, nestedValue]) => nestedValue !== undefined)
    );
  }

  return String(value);
}

function sanitizeFields(fields: LogFields) {
  return sanitizeValue(fields) as Record<string, unknown>;
}

function writeLog(level: LogLevel, payload: Record<string, unknown>) {
  const serialized = JSON.stringify(payload);

  switch (level) {
    case "debug":
      console.debug(serialized);
      break;
    case "info":
      console.info(serialized);
      break;
    case "warn":
      console.warn(serialized);
      break;
    case "error":
      console.error(serialized);
      break;
  }
}

export function logEvent(level: LogLevel, event: string, fields: LogFields = {}) {
  if (!shouldLog(level)) {
    return;
  }

  writeLog(level, {
    timestamp: new Date().toISOString(),
    level,
    event,
    service: "open-model-hub",
    environment: process.env.NODE_ENV || "development",
    ...sanitizeFields(fields)
  });
}

export function logApiRequest(input: ApiRequestLogInput) {
  const level: LogLevel = input.status >= 500 ? "error" : input.status >= 400 ? "warn" : "info";

  logEvent(level, "api.request", input);
}
