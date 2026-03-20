# Worker Runtime v1

## Why this shape

The current product direction is to run background jobs as a dedicated Node.js worker process instead of depending on page clicks or API-triggered manual runs. In practical terms:

- `next start` remains the web / control-plane process
- `node scripts/run-worker.mjs` becomes the background worker process
- both processes share the same database and storage configuration
- worker lifecycle, heartbeat, and shutdown are explicit instead of being implied by UI activity

This follows the mainstream production pattern for self-hosted Node systems: keep the web server focused on requests, and run long-lived background work in a separate process with independent lifecycle control.

## Responsibilities

### Web process

- renders operator UI and dashboards
- exposes authenticated control APIs
- enqueues jobs
- shows worker status, history, and queue depth
- never needs to stay busy just to make background jobs progress

### Worker process

- heartbeats on a fixed cadence
- polls one worker slug on a fixed cadence
- claims queued jobs and executes them
- exits gracefully on `SIGTERM` / `SIGINT`
- marks itself `offline` on clean shutdown

See also `docs/jobs-contract-v1.md` for retry, timeout, stale-running recovery, and audit / metrics rules.

## Runtime contract

### Required environment

- `OMH_WORKER_SLUG`: target worker slug, for example `global-review-ops`
- `OMH_WORKER_ACTOR_ID`: reviewer user id used for job-side audit/reminder actions

### Optional environment

- `OMH_WORKER_POLL_INTERVAL_MS`: queue poll interval, default `5000`
- `OMH_WORKER_HEARTBEAT_INTERVAL_MS`: heartbeat interval, default `10000`
- `OMH_WORKER_RUN_LIMIT`: max jobs per tick, default `10`, max `20`
- `OMH_WORKER_EXIT_ON_IDLE`: exit after an empty tick, default `false`

### CLI usage

```bash
npm run worker:start
npm run worker:once
node scripts/run-worker.mjs --slug=global-review-ops --actor-id=<reviewer-user-id>
```

`--once` is useful for cron-style or ad hoc execution. Long-running production workers should use `npm run worker:start` under a supervisor such as `systemd`, Docker, Nomad, or Kubernetes.

## Lifecycle

### Startup

1. bootstrap runtime alias / TypeScript hooks for the standalone Node process
2. run the same runtime fail-fast validation used by the app
3. load the worker record by slug
4. reject startup if the worker is disabled or already has a fresh `running` heartbeat
5. record an initial heartbeat and begin the poll loop

### Tick loop

Each tick:

1. attempts to claim the worker if it is not already freshly `running`
2. scans queued jobs for that worker scope
3. claims each queued job with an atomic `queued -> running` update
4. executes the claimed job
5. updates success / failure result fields
6. stores a concise worker summary

### Shutdown

On `SIGTERM` or `SIGINT` the runtime:

1. stops scheduling new heartbeats
2. lets the current tick finish
3. marks the worker `offline`
4. disconnects Prisma
5. exits with the appropriate code

## Current guarantees

### Implemented now

- dedicated background process model
- worker heartbeat in independent process
- single-worker-slug mutual exclusion via compare-and-set update
- per-job claim to reduce duplicate execution across worker processes
- graceful shutdown and explicit `offline` state

### Known limitations

- jobs claimed as `running` are not automatically re-queued if a process dies mid-job
- no distributed lease token exists yet beyond status + heartbeat timestamps
- `OMH_WORKER_ACTOR_ID` still points to a real reviewer account because service-account primitives are not implemented yet
- queue retry / timeout / stale-running recovery policy now lives in `docs/jobs-contract-v1.md`

## Recommended deployment shape

### Single-node self-hosted

- process 1: `npm run start`
- process 2: `npm run worker:start`
- database: PostgreSQL target for real production
- artifacts: S3-compatible object storage target for real production

### Multi-instance direction

- one or more web instances behind a load balancer
- one worker deployment per worker slug, or a partitioned worker pool
- shared PostgreSQL and shared object storage
- externalized rate limiting before multi-instance public traffic

## Operations checklist

- set `OMH_RUNTIME_MODE=production`
- set production-safe database and object storage env
- provision a valid reviewer `OMH_WORKER_ACTOR_ID`
- supervise `npm run worker:start` with restart policy
- alert on worker heartbeat staleness and queue backlog growth
- plan stale-running-job recovery before wider multi-worker rollout
