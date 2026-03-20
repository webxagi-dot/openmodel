import "server-only";

type MetricType = "counter" | "gauge";
type MetricLabels = Record<string, string | number | boolean | undefined>;

type MetricSample = {
  labels: Record<string, string>;
  value: number;
};

type RegisteredMetric = {
  help: string;
  type: MetricType;
  samples: Map<string, MetricSample>;
};

type MetricsStore = {
  metrics: Map<string, RegisteredMetric>;
  startedAt: number;
};

const globalMetrics = globalThis as typeof globalThis & {
  __omhMetricsStore?: MetricsStore;
};

function getStore() {
  if (!globalMetrics.__omhMetricsStore) {
    globalMetrics.__omhMetricsStore = {
      metrics: new Map(),
      startedAt: Date.now()
    };
  }

  return globalMetrics.__omhMetricsStore;
}

function sanitizeMetricName(name: string) {
  return name.replace(/[^a-zA-Z0-9_:]/g, "_");
}

function sanitizeLabelName(name: string) {
  return name.replace(/[^a-zA-Z0-9_]/g, "_");
}

function normalizeLabels(labels: MetricLabels = {}) {
  return Object.fromEntries(
    Object.entries(labels)
      .filter(([, value]) => value !== undefined)
      .map(([key, value]) => [sanitizeLabelName(key), String(value)])
      .sort(([left], [right]) => left.localeCompare(right))
  );
}

function getSampleKey(labels: Record<string, string>) {
  return JSON.stringify(labels);
}

function ensureMetric(name: string, help: string, type: MetricType) {
  const normalizedName = sanitizeMetricName(name);
  const store = getStore();
  const existing = store.metrics.get(normalizedName);

  if (existing) {
    return [normalizedName, existing] as const;
  }

  const created: RegisteredMetric = {
    help,
    type,
    samples: new Map()
  };

  store.metrics.set(normalizedName, created);
  return [normalizedName, created] as const;
}

function incrementCounter(name: string, help: string, labels: MetricLabels = {}, value = 1) {
  const [, metric] = ensureMetric(name, help, "counter");
  const normalizedLabels = normalizeLabels(labels);
  const sampleKey = getSampleKey(normalizedLabels);
  const sample = metric.samples.get(sampleKey);

  if (sample) {
    sample.value += value;
    return;
  }

  metric.samples.set(sampleKey, {
    labels: normalizedLabels,
    value
  });
}

function setGauge(name: string, help: string, labels: MetricLabels = {}, value: number) {
  const [, metric] = ensureMetric(name, help, "gauge");
  const normalizedLabels = normalizeLabels(labels);
  const sampleKey = getSampleKey(normalizedLabels);

  metric.samples.set(sampleKey, {
    labels: normalizedLabels,
    value
  });
}

function escapeLabelValue(value: string) {
  return value.replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/"/g, '\\"');
}

function formatMetricLabels(labels: Record<string, string>) {
  const entries = Object.entries(labels);

  if (entries.length === 0) {
    return "";
  }

  return `{${entries.map(([key, value]) => `${key}="${escapeLabelValue(value)}"`).join(",")}}`;
}

function refreshRuntimeMetrics() {
  setGauge(
    "omh_process_uptime_seconds",
    "Seconds since the current Open Model Hub process started.",
    {},
    Number(process.uptime().toFixed(3))
  );
  setGauge(
    "omh_runtime_info",
    "Static runtime metadata for the current Open Model Hub process.",
    {
      node_env: process.env.NODE_ENV || "development"
    },
    1
  );
}

export function recordApiRequestMetric(input: {
  route: string;
  method: string;
  status: number;
  durationMs: number;
}) {
  incrementCounter(
    "omh_http_requests_total",
    "Total instrumented HTTP requests handled by the application.",
    {
      route: input.route,
      method: input.method,
      status: input.status
    }
  );
  incrementCounter(
    "omh_http_request_duration_ms_total",
    "Cumulative request handling time for instrumented HTTP routes in milliseconds.",
    {
      route: input.route,
      method: input.method
    },
    input.durationMs
  );
  setGauge(
    "omh_http_request_duration_ms_last",
    "Last observed request duration for instrumented HTTP routes in milliseconds.",
    {
      route: input.route,
      method: input.method
    },
    input.durationMs
  );
}

export function recordRateLimitMetric(scope: string) {
  incrementCounter(
    "omh_rate_limit_denials_total",
    "Total requests denied by in-memory rate limiting.",
    { scope }
  );
}

export function recordAuthMetric(result: "succeeded" | "failed" | "rate_limited") {
  incrementCounter(
    "omh_auth_sign_in_attempts_total",
    "Total sign-in attempts by outcome.",
    { result }
  );
}

export function recordArtifactTransferMetric(input: {
  direction: "upload" | "download";
  result: "succeeded" | "failed" | "missing" | "rate_limited" | "unauthorized" | "not_found" | "not_modified" | "redirected";
  artifactType?: string;
  sizeBytes?: number;
}) {
  incrementCounter(
    "omh_artifact_transfers_total",
    "Total artifact uploads and downloads by outcome.",
    {
      direction: input.direction,
      result: input.result,
      artifact_type: input.artifactType || "unknown"
    }
  );

  if (typeof input.sizeBytes === "number" && input.sizeBytes >= 0) {
    incrementCounter(
      "omh_artifact_transfer_bytes_total",
      "Cumulative artifact bytes transferred through instrumented routes.",
      {
        direction: input.direction,
        artifact_type: input.artifactType || "unknown"
      },
      input.sizeBytes
    );
  }
}

export function recordBackgroundJobMetric(input: {
  jobType: string;
  status: "succeeded" | "failed";
  durationMs: number;
}) {
  incrementCounter(
    "omh_background_jobs_total",
    "Total processed background jobs by type and status.",
    {
      job_type: input.jobType,
      status: input.status
    }
  );
  incrementCounter(
    "omh_background_job_duration_ms_total",
    "Cumulative background job execution time in milliseconds.",
    {
      job_type: input.jobType,
      status: input.status
    },
    input.durationMs
  );
  setGauge(
    "omh_background_job_duration_ms_last",
    "Last observed background job execution time in milliseconds.",
    {
      job_type: input.jobType,
      status: input.status
    },
    input.durationMs
  );
}

export function recordBackgroundJobLifecycleMetric(input: {
  jobType: string;
  event: "retried" | "timed_out" | "stale_requeued" | "stale_failed";
}) {
  incrementCounter(
    "omh_background_job_lifecycle_events_total",
    "Lifecycle events emitted while orchestrating background job retries, timeouts, and stale recovery.",
    {
      job_type: input.jobType,
      event: input.event
    }
  );
}

export function recordQueueRunMetric(input: {
  scope: string;
  scanned: number;
  succeeded: number;
  failed: number;
}) {
  incrementCounter(
    "omh_job_queue_runs_total",
    "Total queue-run executions by scope.",
    { scope: input.scope }
  );
  incrementCounter(
    "omh_job_queue_jobs_scanned_total",
    "Total queued jobs scanned by queue-run executions.",
    { scope: input.scope },
    input.scanned
  );
  incrementCounter(
    "omh_job_queue_jobs_succeeded_total",
    "Total queued jobs completed successfully inside queue runs.",
    { scope: input.scope },
    input.succeeded
  );
  incrementCounter(
    "omh_job_queue_jobs_failed_total",
    "Total queued jobs failed inside queue runs.",
    { scope: input.scope },
    input.failed
  );
}

export function recordWorkerMetric(input: {
  action: "heartbeat" | "run";
  status: "succeeded" | "failed";
}) {
  incrementCounter(
    "omh_worker_actions_total",
    "Total worker heartbeat and run actions by outcome.",
    {
      action: input.action,
      status: input.status
    }
  );
}

export function recordDeploymentRunMetric(input: {
  result: "queued" | "failed";
  executeNow: boolean;
}) {
  incrementCounter(
    "omh_deployment_runs_total",
    "Total deployment runs queued through the API by outcome.",
    {
      result: input.result,
      execute_now: input.executeNow
    }
  );
}

export function setSubsystemHealthMetric(input: {
  subsystem: string;
  status: "up" | "down";
}) {
  setGauge(
    "omh_subsystem_health",
    "Latest health probe status for critical subsystems, where 1 is up and 0 is down.",
    {
      subsystem: input.subsystem
    },
    input.status === "up" ? 1 : 0
  );
}

export function getMetricsSnapshot() {
  refreshRuntimeMetrics();
  const store = getStore();

  return {
    generatedAt: new Date().toISOString(),
    startedAt: new Date(store.startedAt).toISOString(),
    uptimeSeconds: Number(process.uptime().toFixed(3)),
    metrics: Array.from(store.metrics.entries())
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([name, metric]) => ({
        name,
        help: metric.help,
        type: metric.type,
        samples: Array.from(metric.samples.values())
          .sort((left, right) => getSampleKey(left.labels).localeCompare(getSampleKey(right.labels)))
          .map((sample) => ({
            labels: sample.labels,
            value: sample.value
          }))
      }))
  };
}

export function renderPrometheusMetrics() {
  refreshRuntimeMetrics();
  const store = getStore();
  const lines: string[] = [];

  for (const [name, metric] of Array.from(store.metrics.entries()).sort(([left], [right]) => left.localeCompare(right))) {
    lines.push(`# HELP ${name} ${metric.help}`);
    lines.push(`# TYPE ${name} ${metric.type}`);

    for (const sample of Array.from(metric.samples.values()).sort((left, right) => getSampleKey(left.labels).localeCompare(getSampleKey(right.labels)))) {
      lines.push(`${name}${formatMetricLabels(sample.labels)} ${sample.value}`);
    }
  }

  return `${lines.join("\n")}\n`;
}
