# Open Model Hub

Product-grade starter for a fully open AI platform: models, datasets, skills, organizations, collections, discussions, follows, deployment guides, benchmarks, audits, submission workflow, public trust reports, protected reviewer operations, local artifact evidence, notification inboxes, worker controls, background jobs, and staged SSO/OAuth flows.

## Why this exists

Most "open" model platforms still allow entries with open weights only. This project starts from a stricter product assumption:

- code must be available
- training data or a reproducible data recipe must be available
- weights must be downloadable
- licenses must be explicit and separated
- reproducibility evidence must be visible on the product surface
- reusable skills should be publishable as open packages, not buried in private ops glue
- community curation and discussion should happen in public around the artifacts themselves

## Included now

- landing page with product positioning around transparent, developer-native AI infrastructure
- models catalog with interactive search and filters
- model detail pages with openness audit, deployment guides, deployment studio links, artifacts, governance, benchmarks, and community links
- datasets catalog and dataset detail pages with community links
- first-class skills catalog with interactive search, detail pages, package metadata, deployment guides, deployment studio links, version history, and manifest export
- public organizations directory with community profiles, ecosystem score, and linked models, datasets, and skills
- public collections with curated open stacks across models, datasets, skills, and organizations
- authenticated collection publishing and editing, including private owner drafts and a personal collections view
- public discussion threads with signed-in posting and replies tied to specific resources
- follow/watch controls across resources, collections, and discussion threads with a personal following page
- benchmarks page
- submission workflow page with a live persistence layer
- reviewer dashboard with stored submissions, status transitions, SLA-aware assignments, reminder sweeps, and report visibility controls
- organization workspaces with per-org release tracking, alert states, team invites, and protected submission detail access
- database-backed login with hashed passwords and server-side sessions
- staged SSO / OAuth provider flows with linked provider accounts and local callback handling
- identity inventory plus per-provider config pages for staged SSO settings
- notification center with per-event in-app and email preference controls, including community follow events
- local background job queue for reminder sweeps, artifact reconciliation, and identity audits
- local worker operations surface with heartbeat and scoped queue runs
- public and internal audit export routes for JSON and Markdown handoff
- public audit reports fed from reviewer-controlled publication state
- local artifact uploads stored on disk with protected download routes
- JSON API routes for catalog, collections, discussions, model detail, model deployment bundles, skills listing, skill manifests, skill deployment bundles, organizations, reports, sessions, notification preferences, workers, jobs, reminders, artifacts, SSO, and submissions
- Prisma schema for organizations, users, sessions, submissions, artifacts, review events, reviewer assignments, assignment reminders, notifications, notification preferences, identity providers, OAuth accounts, background jobs, job workers, collections, collection items, discussion threads, discussion posts, and follows

## Local development

```bash
npm install
npm run db:push
npm run db:seed
npm run dev
```

Open `http://localhost:3000` or the active local dev port.

## Seeded accounts

Use `/login` and sign in with one of these development accounts:

- Reviewer: `maya@openmodelhub.local` / `reviewer123`
- Reviewer: `jon@openmodelhub.local` / `reviewer123`
- Reviewer: `sasha@openmodelhub.local` / `reviewer123`
- Org admin: `release@openfrontier.example` / `orgadmin123`
- Org admin: `ops@commonscompute.example` / `orgadmin123`
- Org admin: `submissions@openvision.example` / `orgadmin123`

## Seeded SSO providers

Use `/login` and choose a staged provider:

- `reviewer-console` → reviewer-linked local OIDC flow
- `frontier-sso` → Open Frontier Labs org SSO
- `commons-sso` → Commons Compute org SSO
- `vision-sso` → Open Vision Guild org SSO

## Seeded community data

- 3 public collections spanning release readiness, multilingual evaluation, and multimodal governance
- 3 public discussion threads with seeded replies across models, datasets, and skills
- seeded follows so `/following` is populated for development accounts
- community panels on resource detail pages pointing to related collections and discussions

## Database and storage

- local development uses SQLite via `prisma/dev.db`
- local uploaded evidence is written to `storage/artifacts`
- configure `DATABASE_URL` in `.env`
- configure `ARTIFACT_STORAGE_DRIVER` and `ARTIFACT_STORAGE_ROOT` for artifact storage behavior
- configure `LOG_LEVEL` (`debug`, `info`, `warn`, or `error`) to tune structured JSON logs
- configure `AUDIT_RETENTION_DAYS` to control background pruning of old audit events (defaults to 90)
- set `METRICS_PUBLIC_READ=true` only if `/api/metrics` is protected upstream
- production should move to Postgres and object storage with the same Prisma domain model

## Scripts

- `npm run dev` start the web app
- `npm run build` production build
- `npm run typecheck` run TypeScript checks without emitting output
- `npm run prisma:validate` validate the Prisma schema
- `npm run check` run schema validation, lint, typecheck, and production build together
- `npm run smoke:exports` run a curl-based smoke suite for export/download `GET`, `HEAD`, and `If-None-Match` contracts against a running app
- `npm run smoke:public-api` run a curl-based smoke suite for public JSON and anonymous mixed-read APIs covering `GET`, `HEAD`, `ETag`, `Cache-Control`, and `If-None-Match` contracts against a running app
- `npm run smoke:private-api` run an auto-login smoke suite for reviewer and org-admin private or personalized read APIs covering `GET`, `HEAD`, `Cache-Control: no-store`, and `Vary: Cookie` contracts against a running app
- `npm run smoke:ci` start the production server locally and run the public, private, and export smoke suites end-to-end, including negative auth checks plus reviewer-only audit exports and internal submission export coverage
- `npm run db:migrate` apply checked-in Prisma migrations
- `npm run db:migrate:dev` create and apply a new development migration
- `npm run db:push` sync Prisma schema
- `npm run db:seed` seed users, reminders, notifications, preferences, workers, SSO providers, jobs, deployment destinations, deployment runs, public reports, collections, discussions, follows, and sample local artifacts

## Reference Docs

- `docs/cache-and-product-alignment.md` records the current official-reference-backed cache and product-surface strategy for public, mixed, and private APIs

## Operations

- `GET /api/health` database + artifact storage health probe with request correlation
- `GET /api/metrics` reviewer-protected Prometheus-compatible metrics endpoint, with `?format=json` for structured inspection
- `.github/workflows/ci.yml` runs install, checked-in migrations, the full validation suite, seeds the database, and executes end-to-end smoke coverage in CI
- `next.config.mjs` sets baseline response security headers for the app surface
- reviewer audit trail lives at `/audit` with pagination, a matching JSON feed at `/api/audit`, and filtered exports at `/api/audit/export` for JSON, Markdown, NDJSON, tar bundles, and checksum manifests
- sign-in, submission creation, and discussion posting now have baseline server-side rate limiting
- uploaded artifacts now persist a SHA-256 checksum, support `HEAD` metadata probes, return checksum-aware download headers, and answer matching `If-None-Match` requests with `304 Not Modified`
- submission, report, audit, and deployment stack exports now support `GET` + `HEAD`, return `ETag` + `X-Checksum-SHA256` headers, honor matching `If-None-Match` requests with `304 Not Modified`, and support manifest or bundle handoff formats
- public catalog, resource detail, manifest, deployment, collection, discussion, and anonymous follow APIs now support `GET` + `HEAD`, emit strong `ETag` headers, honor matching `If-None-Match` requests with `304 Not Modified`, and advertise shared-cache-friendly `Cache-Control`, `CDN-Cache-Control`, and `Vercel-CDN-Cache-Control` headers
- reviewer and operator read APIs plus personalized mixed-read responses now support `GET` + `HEAD`, return `Cache-Control: no-store`, and mark session-dependent responses with `Vary: Cookie` to avoid cross-user cache leakage
- `scripts/smoke-export-contracts.sh` auto-discovers public report exports, checks deployment/report export formats plus optional audit/submission routes, and verifies `GET` / `HEAD` / conditional cache behavior with `curl`
- `scripts/smoke-public-json-contracts.sh` discovers seeded public resources and verifies `GET` / `HEAD` / `ETag` / `Cache-Control` contracts for catalog, model, dataset, skill, organization, and report APIs
- `scripts/smoke-private-read-contracts.sh` signs in with seeded reviewer and org-admin accounts, then verifies private JSON and text read contracts across session, audit, jobs, workers, metrics, identity, notifications, deployment, workspace, and submission APIs
- artifact reconcile jobs verify stored files, backfill missing checksums, and surface mismatches
- audit retention jobs prune stale audit events based on `AUDIT_RETENTION_DAYS` and record a fresh retention checkpoint event
- request middleware propagates `x-request-id` across app and API responses
- in-memory observability now tracks API throughput, auth outcomes, artifact transfer volume, worker actions, and background job execution counts

## Useful routes

- `/skills` open skills catalog
- `/organizations` public developer and community directory
- `/deploy` deployment studio for model + skill stack blueprints and saved destination handoff
- `/collections` curated stacks for open resources
- `/following` private watchlist for followed resources, collections, and threads
- `/destinations` saved deployment destination registry with latest host health for organization operators
- `/deployments` tracked deployment queue and run history for organization operators
- `/audit` reviewer-only operations ledger for auth, review, deployment, and community events
- `/discussions` community threads around catalog objects
- `/api/skills` filtered skills API
- `/api/models/[slug]/deploy` model deployment bundle JSON
- `/api/skills/[slug]/deploy` skill deployment bundle JSON
- `/api/deployments/stack` combined model + skill stack blueprint JSON, Markdown runbook, checksum manifest, or tar bundle export with `preflight.sh`, `Makefile`, `bootstrap.sh`, `smoke-test.sh`, generated compose helpers, plus SSH and systemd target adapters
- `/api/deployment-destinations` authenticated deployment destination registry API
- `/api/deployments/runs` authenticated deployment queue and history API
- `/api/skills/[slug]/manifest` portable skill manifest JSON
- `/api/organizations` filtered organizations API
- `/api/collections` collections API
- `/api/discussions` discussions API
- `/api/follows` follow state and watchlist API
- `/api/catalog?organization=open-frontier-labs&type=skills` filtered catalog slice

## Suggested next steps

1. Replace staged SSO with real OIDC / SAML connections.
2. Move local artifact storage to object storage with signed URLs.
3. Promote worker heartbeat and queue drain actions into a daemon or scheduled job runtime.
4. Add benchmark ingestion pipelines and search indexing.
5. Version audit reports as immutable public records.
6. Add package publishing and signature verification for open skills.
7. Add preflight checks, environment validation, and one-click deploy adapters for more runtimes.
8. Add community activity feeds, moderation workflows, and collection item autocomplete.

## Key files

- `app/page.tsx` public landing page and product positioning
- `app/models/page.tsx` model catalog
- `app/skills/page.tsx` skills catalog
- `app/organizations/page.tsx` public organization directory
- `app/collections/page.tsx` public collections index
- `app/discussions/page.tsx` public discussions index and thread creation
- `app/collections/[slug]/page.tsx` collection detail page
- `app/discussions/[id]/page.tsx` discussion thread page and replies
- `app/organizations/[slug]/page.tsx` organization profile and linked catalog surface
- `app/skills/[slug]/page.tsx` skill detail page with package contract and manifest links
- `app/api/catalog/route.ts` filtered unified catalog API
- `app/api/collections/route.ts` collections API
- `app/api/discussions/route.ts` discussions API
- `app/api/discussions/[id]/posts/route.ts` discussion reply API
- `app/following/page.tsx` authenticated following page and watchlist
- `app/api/follows/route.ts` follow state and watchlist API
- `components/follow-toggle-button.tsx` reusable follow/watch control
- `lib/follows.ts` follow target resolution, snapshots, and watchlist helpers
- `app/api/skills/[slug]/manifest/route.ts` portable skill manifest API
- `app/api/models/[slug]/deploy/route.ts` model deployment bundle API
- `app/api/skills/[slug]/deploy/route.ts` skill deployment bundle API
- `app/api/deployments/stack/route.ts` combined stack blueprint API with checksum-aware JSON, Markdown, manifest, and tar exports
- `app/deploy/page.tsx` deployment studio, stack builder, target adapter chooser, and saved destination personalization
- `components/deployment-panel.tsx` reusable deployment and quick-run surface
- `app/destinations/page.tsx` destination registry for saved remote hosts, service targets, and latest deployment health
- `app/deployments/page.tsx` deployment queue and run history surface
- `components/deployment-destinations-panel.tsx` CRUD surface for destination management and latest run visibility
- `components/deployment-runs-panel.tsx` operator panel for updating run status, summaries, and log excerpts
- `components/deployment-stack-blueprint.tsx` combined stack blueprint view with target adapters, tracked launch queueing, and bundle quickstart commands
- `lib/deployment-exports.ts` tar bundle, quickstart, and Markdown runbook export helpers
- `lib/export-artifacts.ts` checksum-aware export artifact, manifest, and response helpers
- `lib/deployments.ts` deployment bundle, stack blueprint generation, and target adapter artifacts
- `lib/deployment-destinations.ts` persisted destination registry helpers with latest run health snapshots
- `lib/deployment-destination-plans.ts` saved-destination launch plan generation
- `lib/deployment-runs.ts` deployment queue creation, history, metrics, and state transitions
- `app/api/organizations/route.ts` organizations API
- `app/api/organizations/[slug]/route.ts` organization detail API
- `prisma/schema.prisma` persistence model
- `prisma/seed.mjs` local sample data, invites, jobs, workers, providers, notifications, preferences, community seeds, and files
- `lib/catalog.ts` public organization and skills registry helpers
- `lib/community.ts` collections, discussions, and resource resolution helpers
- `docs/architecture.md` roadmap and system direction
