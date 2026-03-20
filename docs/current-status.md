# Current Status — 2026-03-12

## What is shipping now
- The product has a working Next.js + Prisma application shell with a real SQLite-backed catalog.
- Public model, dataset, and skill resources now use the `resource` / `resourceVersion` schema instead of static page-only fixtures.
- The home page, models index, model detail page, datasets index, dataset detail page, skills index, skill detail page, organizations index, organization detail page, catalog API, and deployment studio all read published catalog data from the database.
- Model and skill deployment bundles now resolve against the current published resource versions in the database.
- Community and follow surfaces now resolve public models, datasets, skills, and organizations through the DB-backed read layer instead of static fixtures.
- The submission queue now accepts model, dataset, and skill releases, including skill-specific manifest requirements and artifact labeling.
- Reviewer approval now materializes submissions directly into the live `resource` / `resourceVersion` catalog, creating or updating public model, dataset, and skill resources automatically.
- Submission detail pages and public audit reports now expose the linked published resource when a reviewed release has already gone live.
- The model APIs, dataset APIs, skill APIs, organization APIs, catalog API, and follow-status API now expose DB-backed payloads for the public product surface.
- Safe public catalog, resource, organization, and anonymous follow reads now use Next.js 14-compatible tagged server-side data caching, while signed-in reads stay outside shared caches.
- Public collection and discussion surfaces now ship normalized community DTOs with embedded resource context and preview slices, reducing N+1 reads and making cache boundaries explicit.
- Community list APIs now emit GitHub-style paginated `Link` headers, discussions enforce a four-pin moderation cap, and reviewer collection featuring is live from the detail surface.
- Publication, collection, discussion, and follow writes now invalidate both route paths and data-cache tags so public surfaces refresh immediately.
- Deployment runs can resolve stack blueprints against DB-backed models and DB-backed compatible skills.
- Deployment control now tracks staged run states, timeline progress, destination health, current live release pointers, and rollback handoffs for saved environments.

## User-visible experience today
- Users can browse published models, datasets, and skills and inspect openness evidence, provenance, governance, manifests, and release metadata on live detail pages.
- Users can browse organizations with DB-backed missions, community profiles, counts, and ecosystem scores derived from live published resources.
- Users can open the deployment studio, choose a published model, attach a compatible skill, and generate deployable stack instructions from live catalog metadata.
- Workspace admins can queue-only or queue-and-start tracked deployment runs, move them through preflight / bootstrap / verify states, open a dedicated run detail page, and queue rollback runs against the last healthy destination revision.
- Users can open collections, discussions, and follow-status surfaces and get DB-backed model, dataset, and skill references instead of stale static skill payloads.
- Reviewers can pin up to four high-signal discussions and feature curated collections directly in the product, while public clients receive paginated community APIs with navigable `Link` headers.
- Users can submit models, datasets, and skills into a live review queue via `/submit`, and skill submissions now produce the right manifest/fixture artifact set.
- Reviewers can approve a submission and see it appear immediately on its public route and API payload without a manual backfill step.
- Submission-derived skill releases now generate package metadata and manifest payloads even when no static seed fixture exists for that skill slug.
- The system can return product payloads from:
  - `/api/catalog`
  - `/api/models/[slug]`
  - `/api/models/[slug]/deploy`
  - `/api/datasets`
  - `/api/datasets/[slug]`
  - `/api/skills`
  - `/api/skills/[slug]`
  - `/api/skills/[slug]/deploy`
  - `/api/skills/[slug]/manifest`
  - `/api/organizations`
  - `/api/organizations/[slug]`
  - `/api/deployments/stack`
  - `/api/follows?type=skill&key=release-readiness-auditor`
  - `/api/submissions`
- Production build validation now passes with the DB-backed skills slice, dynamic skill package generation, and approval-to-catalog publishing included.

## What is still not product-complete
- Organization profile editing is still overlay-based for seeded teams; custom post-publish editing for new organizations is not implemented yet.
- Seeded content still dominates the catalog experience; reviewer-created public resources exist, but richer metadata editing after publish is still missing.
- Artifact uploads, checksum verification, license evidence validation, and training-data disclosure workflows still need execution-grade implementation.
- Search, ranking, moderation, notifications, and workspace governance need deeper production hardening.
- Real multi-user auth, storage isolation, background workers, audit logging, and observability are still at prototype depth.
- Deployment execution is still operator-driven rather than remotely automated; secrets injection, live log streaming, and automatic health / verification checks still need a true control plane backend.
- Static catalog helpers in legacy modules still exist for non-critical product internals and should eventually be retired behind the unified DB-backed read layer.

## Reference note
- See `docs/cache-and-product-alignment.md` for the current external-reference-backed cache, personalization, and product-surface strategy.

## Highest-priority next steps
1. Add a post-publish organization and resource metadata editing flow so maintainers can enrich public pages without touching seed data.
2. Add artifact storage, integrity verification, and evidence validation to enforce the openness standard at publish time.
3. Add remote execution workers, live logs, and secret injection so deployment control moves from tracked handoff to true automated execution.
4. Harden search, notifications, moderation, and workspace governance for real production usage.
5. Retire remaining legacy static catalog helpers behind the unified DB-backed read layer.

## Validation snapshot
- `npm run db:push` ✅
- `npx prisma generate` ✅
- `npm run lint` ✅
- `npm run typecheck` ✅
- `npm run build` ✅
- `OMH_BASE_URL="http://127.0.0.1:3102" bash scripts/smoke-public-json-contracts.sh` ✅
- `OMH_BASE_URL="http://127.0.0.1:3102" bash scripts/smoke-private-read-contracts.sh` ✅
- DB-backed public routes and APIs for models, datasets, skills, organizations, deployment, community, and follows now compile successfully in the production build ✅
- Local smoke checks passed for `/`, `/skills`, `/skills/release-readiness-auditor`, `/api/skills`, `/api/skills/release-readiness-auditor`, `/api/skills/release-readiness-auditor/deploy`, `/api/skills/release-readiness-auditor/manifest`, `/deploy?model=atlas-7b-instruct&skill=release-readiness-auditor`, `/api/catalog?type=skills`, `/organizations/open-frontier-labs`, and `/models/atlas-7b-instruct` ✅
- Local smoke checks also passed for `/collections`, `/collections/multilingual-eval-stack`, `/discussions`, `/discussions/cmmknb63h00346f3fvmi82n8x`, `/following`, `/api/follows?type=skill&key=release-readiness-auditor`, `/api/follows?type=model&key=atlas-7b-instruct`, `/collections?type=skill&slug=release-readiness-auditor`, and `/discussions?type=skill&slug=release-readiness-auditor` ✅
- Unauthenticated access to `/api/follows?mine=true` correctly returns `401` ✅
- Local smoke checks passed for `/submit`, and a real `POST /api/submissions` call successfully created a `skill` submission with `Skill source`, `Example fixtures`, `Skill manifest`, and `Validation report` artifacts ✅
- End-to-end approval-to-catalog smoke checks passed for fresh `skill`, `model`, and `dataset` submissions, with reviewer approval automatically materializing live public resources and APIs for each release type ✅
- Organization directory, detail pages, API payloads, sitemap entries, follows, and community references are now driven by DB-backed public organizations instead of the static seeded list ✅
- Deployment runs now support staged statuses, detailed run pages, queue-and-start from `/deploy`, rollback queueing, and destination health / current release tracking ✅
- Reversible reviewer moderation checks now pass for collection featuring and discussion pin/unpin flows against the local production server ✅
