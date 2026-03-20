# Architecture direction

## Product pillars

1. **Catalog** — models, datasets, skills, organizations, collections, discussions, deployment bundles, and artifacts.
2. **Audit** — structured openness evidence and reviewer workflows.
3. **Evaluation** — benchmark runs, leaderboards, and reproducibility metadata.
4. **Governance** — licensing, provenance, takedowns, risk disclosures, package contracts, and public community review.
5. **Operations** — authentication, workspace boundaries, reviewer assignment, team access, reminders, notifications, workers, jobs, exports, and publish flows.

## Current implementation

- **web app**: Next.js app router product surface
- **sample catalog**: typed in-memory catalog for flagship releases
- **skills registry**: open skill catalog with package metadata, version history, manifest exports, deployment bundles, and reusable workflow documentation
- **public organization directory**: community profiles, ecosystem score, and linked models, datasets, and skills
- **collections layer**: curated open stacks assembled from models, datasets, skills, and organizations, with authenticated publishing, editing, and private owner drafts
- **discussion layer**: public threads and replies attached to specific catalog resources
- **follow layer**: watchlists across resources, collections, and discussion threads with notification fan-out for community activity
- **review queue**: Prisma-backed submissions, artifacts, review events, assignments, reminders, SLAs, and publication state
- **artifact intake**: local disk uploads with protected download routes and seeded sample files
- **notification layer**: inbox records plus per-event delivery preferences for assignments, reminders, uploads, reports, and job outcomes
- **job queue**: local background job records for reminder sweeps, artifact reconciliation, and identity audits
- **worker layer**: local worker records with heartbeat, scoped queue runs, and operator summaries
- **workspace access layer**: organization members, local invite records, revocation controls, and team-level operations surfaces
- **identity layer**: database users, hashed passwords, sessions, staged SSO providers, linked OAuth accounts, provider config editing, and permission checks
- **public trust layer**: published audit reports derived from reviewer-controlled visibility
- **catalog APIs**: filtered catalog, skills, organization, collections, discussions, deployment bundle, stack blueprint, and manifest routes for local product integration
- **deployment layer**: generated runbooks for local model serving, API deployment, workerized skills, CI-ready automation blueprints, combined model + skill stack generation, downloadable deployment bundles with preflight checks, `Makefile`, bootstrap scripts, smoke tests, generated compose manifests, target adapters for SSH handoff plus Linux services, a saved destination registry for repeatable team handoffs, and deployment run records with queue state, operator summaries, and destination health snapshots
- **local database**: SQLite for development via `prisma/dev.db`

## Recommended next backend slice

- `oauth_callbacks`
- `workspace_invites`
- `artifact_mirrors`
- `audit_evidence`
- `benchmark_runs`
- `benchmark_jobs`
- `review_escalation_jobs`
- `worker_leases`
- `workspace_memberships`
- `audit_export_jobs`
- `billing_accounts`
- `audit_exports`
- `skill_packages`
- `skill_release_signatures`
- `organization_profiles`
- `community_activity_feeds`
- `community_moderation_cases`
- `collection_item_autocomplete`

## Recommended service boundaries

- **web app**: Next.js product surface and dashboards
- **catalog API**: typed read APIs for search and detail pages
- **skills registry service**: package manifests, compatibility contracts, release history, and signature verification
- **organization directory service**: public team profiles, ecosystem metrics, and discoverability metadata
- **community service**: collections, discussions, follows, moderation, and subscriptions around catalog resources
- **review service**: release intake, validation jobs, reviewer queues, SLAs, reminders, and report publishing
- **artifact service**: checksums, protected downloads, mirrors, and manifests
- **notification service**: inbox fan-out, digest generation, and delivery preferences
- **job service**: background queue orchestration, retries, and operator controls
- **worker service**: local queue runners, health, heartbeats, and execution leases
- **workspace access service**: members, invites, approvals, and access-change audit trails
- **identity service**: organizations, reviewers, roles, sessions, SSO providers, and enterprise access

## Operating principle

Do not treat openness as metadata. Treat it as a first-class product object with evidence, workflows, manifests, package contracts, permissions, community curation, discussion, deadlines, reminders, jobs, exports, notifications, and review states.

## Production direction

- replace staged SSO with real OIDC / SAML and enterprise provisioning
- switch from SQLite to Postgres
- move reminder sweeps and queue processing into managed worker infrastructure
- move local uploads to object storage and signed delivery
- version audit reports as immutable public records
- add benchmark execution, search indexing, and audit export pipelines
- add package publishing, artifact signing, and integrity verification for open skills
- expose organization profile management as part of authenticated workspaces
- add moderation workflows, richer activity feeds, search/autocomplete, and digest subscriptions for the community layer
