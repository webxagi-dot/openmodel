PostgreSQL migration history for Open Model Hub.

Current baseline:

- `20260313000000_init_postgresql` generated with Prisma CLI `migrate diff --from-empty --to-schema prisma/schema.postgresql.prisma --script`

Before adding a new PostgreSQL migration, run:

- `npm run prisma:sync:postgres-schema`
- `DATABASE_URL=... DIRECT_URL=... npm run db:migrate:postgres:dev -- --name <migration-name>`
- `npm run audit:postgres-migrations`
