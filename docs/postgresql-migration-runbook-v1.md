# Open Model Hub PostgreSQL Migration Runbook v1（2026-03-13）

## 目标

把 PostgreSQL 路径从“代码支持 provider 切换”推进为“团队可以按统一流程做 migration、deploy、rollback、hotfix 恢复”。

这份 runbook 基于 Prisma 官方 v7 路线整理，并结合本仓库当前脚手架落地。

---

## 当前约定

### 运行时
- Prisma runtime 通过 `@prisma/adapter-pg` 连接 PostgreSQL
- `DATABASE_URL` 供应用运行时使用

### CLI / migration
- Prisma CLI 通过 `prisma.config.ts` 读取 datasource URL
- PostgreSQL 模式下优先读取 `DIRECT_URL`
- 如无 `DIRECT_URL`，CLI 回退到 `DATABASE_URL`

这与 Prisma 官方针对 pooled/runtime URL 与 direct migration URL 的建议一致。

---

## 推荐环境变量

### 本地 SQLite
- `OMH_DATABASE_PROVIDER=sqlite`
- `DATABASE_URL=file:./prisma/dev.db`

### PostgreSQL 预发 / 生产
- `OMH_DATABASE_PROVIDER=postgresql`
- `DATABASE_URL=postgresql://...`（应用运行时）
- `DIRECT_URL=postgresql://...`（Prisma CLI migration 直连）
- `SHADOW_DATABASE_URL=postgresql://...`（多 migration 审计 / drift 校验推荐）

如果你使用连接池或 serverless provider，`DIRECT_URL` 应该指向非 pooler 的直连地址。

---

## 当前基线

当前仓库已经提交第一版 PostgreSQL 基线 migration：

- `prisma/migrations-postgresql/20260313000000_init_postgresql/migration.sql`

这份 SQL 由当前 `prisma/schema.postgresql.prisma` 通过 Prisma CLI `migrate diff --from-empty --to-schema` 生成。

## 仓库内命令

通用 wrapper：

- `npm run prisma:postgres -- <args...>`

常用命令：

- `npm run db:migrate:postgres:status`
- `npm run db:migrate:postgres:deploy`
- `npm run db:migrate:postgres:dev -- --name <migration-name>`
- `npm run db:migrate:postgres:resolve -- --applied <migration-name>`
- `npm run db:execute:postgres -- --file <sql-file>`
- `npm run prisma:validate:postgres`
- `npm run prisma:generate:postgres`
- `npm run audit:postgres-migrations`
- `npm run rehearse:postgres-migrations`

当前 `audit:postgres-migrations` 有两种模式：

- 只有首个 baseline migration 时，离线比较 baseline SQL 与当前 schema
- 当进入多 migration 阶段后，要求提供 `SHADOW_DATABASE_URL`（或 `DIRECT_URL`）走 Prisma 官方 `migrate diff --from-migrations` 校验

---

## 开发环境流程

### 1. 改 schema
先更新 `prisma/schema.prisma`。

### 2. 同步 PostgreSQL schema 视图
仓库已在相关脚本里自动执行：

- `npm run prisma:sync:postgres-schema`

### 3. 生成并应用开发 migration

```bash
DATABASE_URL=postgresql://... \
DIRECT_URL=postgresql://... \
npm run db:migrate:postgres:dev -- --name add-something
```

Prisma 官方说明里，`migrate dev` 只用于 development，不应在 production 使用。

### 4. 重新生成 PostgreSQL Prisma Client

```bash
DATABASE_URL=postgresql://... \
DIRECT_URL=postgresql://... \
npm run prisma:generate:postgres
```

仓库当前会把 SQLite / PostgreSQL Prisma Client 生成到不同目录，避免一次 Postgres 生成覆盖本地 SQLite 构建所需客户端。

---

## 预发 / 生产部署流程

### 0. 做一次 rehearsal（推荐）

```bash
DATABASE_URL=postgresql://... \
DIRECT_URL=postgresql://... \
SHADOW_DATABASE_URL=postgresql://... \
npm run rehearse:postgres-migrations
```

默认只做校验，不会执行 `migrate deploy`。
如需在 rehearsal 中一并应用 pending migrations，可显式加：

```bash
OMH_POSTGRES_REHEARSAL_APPLY=true \
DATABASE_URL=postgresql://... \
DIRECT_URL=postgresql://... \
SHADOW_DATABASE_URL=postgresql://... \
npm run rehearse:postgres-migrations
```

### 1. 检查 migration 状态

```bash
DATABASE_URL=postgresql://... \
DIRECT_URL=postgresql://... \
npm run db:migrate:postgres:status
```

### 2. 部署 pending migrations

```bash
DATABASE_URL=postgresql://... \
DIRECT_URL=postgresql://... \
npm run db:migrate:postgres:deploy
```

Prisma 官方文档强调：`migrate deploy` 用于非开发环境；它不会做 drift 检测，也不会 reset 数据库。

---

## 回滚 / 失败迁移恢复

### 原则
- 不在 production 使用 `migrate reset`
- 先用 `migrate status` 确认状态
- 对失败迁移，用 `migrate diff` + `db execute` + `migrate resolve` 恢复

### 回滚到失败前状态
根据 Prisma 官方 production troubleshooting：

1. 用 `migrate diff` 生成 backward SQL
2. 用 `db execute` 执行 SQL
3. 用 `migrate resolve --rolled-back <migration>` 标记失败 migration 已回滚

示意命令：

```bash
DATABASE_URL=postgresql://runtime... \
DIRECT_URL=postgresql://direct... \
npm run prisma:postgres -- migrate diff \
  --from-config-datasource \
  --to-migrations ./prisma/migrations-postgresql \
  --script > backward.sql

DATABASE_URL=postgresql://runtime... \
DIRECT_URL=postgresql://direct... \
npm run db:execute:postgres -- --file backward.sql

DATABASE_URL=postgresql://runtime... \
DIRECT_URL=postgresql://direct... \
npm run db:migrate:postgres:resolve -- --rolled-back <migration-name>
```

### 修完数据后继续前进
如果是部分 migration 失败，但你决定继续推进：

1. 修复数据问题
2. 用 `migrate diff --from-config-datasource --to-schema prisma/schema.postgresql.prisma --script > forward.sql`
3. `db execute --file forward.sql`
4. `migrate resolve --applied <migration-name>`

---

## 当前仓库限制

当前仓库已经有首个 PostgreSQL baseline migration，但还没有经过真实 PostgreSQL 环境的连续增量演练。

这意味着：

- provider / adapter / CLI 路线已经打通
- baseline migration 已就位
- 但真正切 production 前，还需要在真实 PostgreSQL 环境上继续建立后续 migration 历史并演练恢复流程

---

## 官方参考

- Prisma PostgreSQL connector
- Prisma Migrate development and production workflow
- Prisma `migrate deploy`
- Prisma `migrate status`
- Prisma `migrate resolve`
- Prisma `migrate diff`
- Prisma `db execute`
- Prisma patching & hotfixing workflow
