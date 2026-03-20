# Jobs Contract v1

## Scope

This document defines the execution contract for database-backed background jobs in Open Model Hub.

Current job types:

- `reminder_sweep`
- `artifact_reconcile`
- `identity_provider_audit`
- `audit_retention`

The immediate goal is not to introduce an external queue yet. The goal is to make the current queue deterministic enough that future executor or outbox work can reuse the same contract.

## Payload schema

All current job types use a validated payload contract backed by `zod` in `lib/job-runtime.ts`.

Current payload fields:

- `organizationSlug?`: optional organization scope selector

Payloads are serialized into the existing `BackgroundJob.payload` string field and parsed through a type-specific schema before execution.

## Execution policy

Each job type now declares a runtime policy in `lib/job-runtime.ts`:

- `maxAttempts`
- `timeoutMs`
- `retryBaseDelayMs`
- `retryMaxDelayMs`
- `staleAfterMs`

This gives every job a stable place to define:

- how long a single attempt may run
- how many times it may be retried
- how retry delay scales
- when a `running` job is considered stale and eligible for recovery

## Retry rules

When a job attempt fails and the attempt budget is not exhausted:

1. the job is moved back to `queued`
2. `scheduledAt` is pushed forward using exponential backoff
3. `resultSummary` records the next retry slot
4. `lastError` stores the normalized failure reason

Intermediate retry scheduling does not emit a terminal failure notification.

## Timeout and cancellation rules

Jobs run through `runBackgroundJobWithTimeout(...)` in `lib/job-runtime.ts`.

The runtime uses `AbortController` for cooperative cancellation:

- a timer aborts the job signal when `timeoutMs` is exceeded
- job handlers are expected to call `assertBackgroundJobSignalNotAborted(...)` between meaningful units of work
- the current implementation is cooperative, not force-kill; long blocking calls still need to return before the abort is observed

This is the current v1 rule set:

- timeout increments timeout lifecycle metrics
- timeout can still retry if attempt budget remains
- timeout becomes terminal failure after the final allowed attempt

## Stale running recovery

Before processing queued jobs, the runner scans `running` jobs in scope.

If a running job has exceeded its `staleAfterMs` threshold:

- it is re-queued immediately when retry budget remains
- it is terminally failed when retry budget is exhausted

This is the current recovery path for worker or process crashes during a claimed attempt.

## Summary and error normalization

Current normalization rules:

- `resultSummary` is trimmed, whitespace-normalized, and capped
- `lastError` is trimmed, whitespace-normalized, and capped
- retry scheduling writes a structured human-readable summary into `resultSummary`
- stale recovery writes an explicit operator summary explaining why the job was re-queued or failed

## Audit and metrics contract

### Structured logs

The runtime emits structured log events for:

- job start
- job success
- retry scheduled
- timeout-induced failure or retry
- stale requeue
- stale terminal failure

### Metrics

Current metrics split terminal outcomes from orchestration events:

- `omh_background_jobs_total`
- `omh_background_job_duration_ms_total`
- `omh_background_job_duration_ms_last`
- `omh_background_job_lifecycle_events_total`

### Audit trail

The runtime records durable audit events for:

- retry scheduling
- timeout terminal failure
- terminal failure
- stale requeue
- stale terminal failure

## Current limitations

- cancellation is cooperative; there is no hard kill for an in-flight async operation
- there is still no per-attempt row or separate attempt history table
- stale recovery uses `startedAt` age, not a dedicated per-job heartbeat or lease token
- terminal state set by a timed-out attempt still depends on the handler observing abort checkpoints

## Next-step fit

This contract is designed so that later work can add:

- dedicated service accounts for worker actors
- explicit lease tokens
- cancel-request fields and operator-triggered cancellation
- per-attempt history tables
- executor / webhook outbox processors without changing the core contract shape
