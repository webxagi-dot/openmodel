# Cache and Product Alignment — 2026-03-12

## Why this exists

This project is now beyond prototype-only hardening. We need a written record of which current platform patterns we are intentionally following, which ones we are deferring, and how that maps to the codebase.

The goal is not to copy competitors blindly. The goal is to absorb proven technical and product patterns from leading platforms, keep the openness mission intact, and apply the right subset to Open Model Hub.

## Current external reference set

Verified on 2026-03-12 against official docs and product documentation:

- Next.js `unstable_cache` — <https://nextjs.org/docs/app/api-reference/functions/unstable_cache>
- Next.js `use cache` — <https://nextjs.org/docs/app/api-reference/directives/use-cache>
- Next.js `revalidateTag` — <https://nextjs.org/docs/app/api-reference/functions/revalidateTag>
- Vercel cache-control headers — <https://vercel.com/docs/headers/cache-control-headers>
- Cloudflare origin cache control — <https://developers.cloudflare.com/cache/concepts/cache-control/>
- Cloudflare cache behavior for `HEAD` and `Set-Cookie` — <https://developers.cloudflare.com/cache/concepts/cache-behavior/>
- GitHub REST API best practices — <https://docs.github.com/rest/guides/best-practices-for-integrators>
- GitHub REST API pagination — <https://docs.github.com/rest/using-the-rest-api/using-pagination-in-the-rest-api>
- GitHub Discussions docs — <https://docs.github.com/en/discussions>
- GitHub managing discussions — <https://docs.github.com/discussions/managing-discussions-for-your-community/managing-discussions>
- GitHub notifications configuration — <https://docs.github.com/en/subscriptions-and-notifications/get-started/configuring-notifications>
- Hugging Face Hub notifications — <https://huggingface.co/docs/hub/notifications>
- Hugging Face Hub webhooks — <https://huggingface.co/docs/hub/en/webhooks>
- Hugging Face Hub collections — <https://huggingface.co/docs/hub/collections>
- Hugging Face Hub collection API guide — <https://huggingface.co/docs/huggingface_hub/en/guides/collections>
- Hugging Face Hub overview — <https://huggingface.co/docs/hub/main/en/index>

## What we are explicitly adopting

### 1. Anonymous reads should be cache-friendly

Following current Next.js, Vercel, Cloudflare, and GitHub guidance, public read endpoints should:

- support `GET` and `HEAD`
- emit stable `ETag` headers
- honor `If-None-Match` with `304 Not Modified`
- separate browser cache behavior from CDN cache behavior
- keep expensive public reads cheap at the edge

In this repo, that now means:

- public JSON routes emit `Cache-Control`, `CDN-Cache-Control`, and `Vercel-CDN-Cache-Control`
- public JSON routes support `HEAD`
- export and artifact routes support conditional requests
- public mixed-read endpoints use the public path only when the request is truly anonymous

### 2. Personalized reads must never bleed across users

Cloudflare documents special handling around cookies and cache eligibility, and Next.js explicitly recommends reading dynamic runtime state outside cache scopes and passing it in deliberately.

In this repo, that now means:

- session-dependent responses use `Cache-Control: no-store`
- session-dependent responses emit `Vary: Cookie`
- mixed endpoints such as follows and personal collections use a split strategy:
  - anonymous requests use the public cacheable path
  - requests with cookies use the private non-cacheable path

### 3. Product surfaces should combine public discovery with personal workflows

Hugging Face and GitHub both demonstrate a strong pattern:

- public objects are discoverable and linkable
- community interactions sit next to the public objects
- notifications and watch/follow systems personalize the operator or contributor experience
- write-heavy activity is eventful and should eventually fan out through webhooks or background jobs instead of polling loops

In this repo, that maps to:

- public catalog, collections, discussions, reports, and follow snapshots for anonymous traffic
- private watchlists, notifications, reviewer views, and workspace operations for signed-in traffic
- smoke coverage for both anonymous and signed-in contracts

### 4. The newest Next.js route is `use cache`, but the compatible bridge here is still valid

The latest Next.js docs recommend `use cache` in Next.js 16, while this repository currently runs on Next.js 14.

So the practical migration path is:

1. fix HTTP cache correctness first
2. isolate dynamic request state from public response generation
3. add targeted server-side data caching where it is safe
4. migrate to `use cache` / cache components when the repo upgrades its Next.js baseline

That avoids mixing framework-upgrade work with runtime correctness work.

## What is already implemented in this repo

### Public delivery contract

Implemented now:

- strong `ETag` on public JSON and export routes
- `If-None-Match` support with `304`
- `GET` plus `HEAD`
- public/browser and CDN cache header separation
- anonymous mixed-read handling for:
  - collections
  - discussions
  - follow snapshots

### Private delivery contract

Implemented now:

- `GET` plus `HEAD`
- `Cache-Control: no-store`
- `Vary: Cookie`
- smoke coverage for reviewer and org-admin reads

### Operational verification

Implemented now:

- public smoke suite for cacheability and conditional requests
- private smoke suite with seeded-account auto-login
- build, lint, and type validation after each contract hardening pass

### Safe public data caching

Implemented now:

- `unstable_cache` on safe public model, dataset, skill, organization, catalog, and anonymous follow reads
- reusable cache tags for public resource, organization, catalog, collection, discussion, and follow surfaces
- `revalidateTag` wired into publication, collection, discussion, and follow mutations so hot public reads refresh immediately
- signed-in and cookie-bound reads kept outside shared cache scopes

### Community DTO and surface patterns

Implemented now:

- public collection APIs and pages now ship normalized DTOs instead of raw Prisma `Date` payloads
- collection previews are deliberately truncated to the first three resources, staying closer to current Hugging Face collection preview density
- collection and discussion list endpoints now emit GitHub-style paginated `Link` headers with `next` / `last` on page 1 and `prev` / `first` once clients paginate deeper
- discussion list and detail payloads now embed resource context directly so list surfaces avoid N+1 lookups and stay closer to GitHub-style threaded context delivery
- reviewer moderation now supports pinning discussions with a hard cap of four concurrent pins, matching GitHub's documented discussion curation model
- reviewer moderation now supports featuring public collections directly from the product surface instead of relying on seed-time flags only
- resource publication now refreshes dependent collection and discussion caches so public community surfaces do not lag behind catalog updates

## What we are intentionally not doing yet

### 1. Full `use cache` migration

Reason:

- current framework baseline is Next.js 14
- upgrading the framework and changing cache primitives at the same time would raise risk unnecessarily

### 2. Remote cache handler rollout

Next.js now documents remote cache handlers and `use cache: remote`, but that is not the right first move here.

Reason:

- the repo still uses SQLite and local artifact storage
- the next constraint is correctness and invalidation, not distributed cache scale

### 3. Poll-driven product behavior for community or workflow changes

GitHub and Hugging Face both push product ecosystems toward events, notifications, and webhook-style updates.

Reason for deferral:

- we already have jobs, notifications, and audit plumbing
- the next step should be event-triggered invalidation and fan-out, not more polling endpoints

## Next implementation steps

### Near-term

- extend safe server-side data caching to normalized community DTOs instead of raw Prisma records with `Date` fields
- keep adding tag invalidation anywhere new public write paths or event fan-out surfaces appear
- keep anonymous and signed-in paths separate for all mixed-read endpoints

### Mid-term

- upgrade the repo to a Next.js baseline that supports `use cache` adoption cleanly
- move hot public reads to cache components / tagged cache scopes
- introduce webhook/event-driven refresh hooks for downstream integrations

### Product direction guardrails

When choosing between features, prefer work that improves all three of these at once:

- public discoverability of open assets
- trustworthy evidence and reproducibility workflows
- low-latency operator and community experiences

That is the path most aligned with both the current platform landscape and this product's mission.
