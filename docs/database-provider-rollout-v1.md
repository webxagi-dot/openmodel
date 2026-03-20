# Open Model Hub Database Provider Rollout v1（2026-03-13）

## 目标

把项目从“默认只有 SQLite 现实承载”推进为“SQLite 本地开发、PostgreSQL 生产基线”的可执行切换路径。

这次改动先完成三件事：

- provider 选择从隐含状态改为显式配置
- Prisma schema 可以按 provider 切换
- Postgres 路径在启动期具备依赖与配置校验

---

## 当前实现

当前相关文件：

- `lib/database-config.ts`
- `prisma.config.ts`
- `prisma/schema.prisma`
- `prisma/schema.postgresql.prisma`
- `scripts/sync-prisma-provider-schema.mjs`
- `scripts/rehearse-postgres-migrations.sh`
- `lib/prisma.ts`

当前约定：

- `OMH_DATABASE_PROVIDER=sqlite` 用于本地默认模式
- `OMH_DATABASE_PROVIDER=postgresql` 用于 Postgres 目标模式
- 若未显式设置 provider，会回退到 `DATABASE_URL` 推断

---

## Schema 策略

当前仍以：

- `prisma/schema.prisma` 作为 SQLite 主 schema

同时通过脚本生成：

- `prisma/schema.postgresql.prisma`

同步命令：

- `npm run prisma:sync:postgres-schema`

校验命令：

- `npm run prisma:validate`
- `npm run prisma:validate:postgres`

这样做的目的不是长期维护两份手写 schema，而是先保证 provider 切换时模型层保持一致。

---

## Runtime 策略

当前 `lib/prisma.ts` 已按 provider 选择 adapter：

- SQLite → `@prisma/adapter-better-sqlite3`
- PostgreSQL → `@prisma/adapter-pg`

其中 PostgreSQL 路径当前还要求：

- 安装 `@prisma/adapter-pg`
- 安装 `pg`
- Prisma Client 现在按 provider 生成到独立目录，避免 SQLite / PostgreSQL 互相污染构建产物

若这些条件不满足，启动期配置校验会直接拒绝，避免“看起来切到 Postgres、实际运行会炸”的假成功状态。

---

## 推荐切换步骤

### 本地开发
- 保持 `DATABASE_URL=file:./prisma/dev.db`
- 保持 `OMH_DATABASE_PROVIDER=sqlite`
- 正常使用 `prisma/schema.prisma`

### 预发验证
- 设置 `OMH_DATABASE_PROVIDER=postgresql`
- 设置真实 `DATABASE_URL=postgresql://...`
- 安装 `@prisma/adapter-pg` 与 `pg`
- 运行 `npm run prisma:sync:postgres-schema`
- 运行 `npm run prisma:validate:postgres`
- 运行 `npm run prisma:generate:postgres`

### 正式生产
- 只允许 PostgreSQL
- 不再接受 SQLite 作为常规生产数据库
- 所有 Prisma migrate / generate 流程都走 PostgreSQL provider

---

## 当前已知缺口

这还不是完整的 Postgres 生产切换完成态，仍缺：

- PostgreSQL 专用 migrations 落地
- 真实 Postgres 依赖安装与运行验证
- 数据迁移与回滚方案
- 生产连接池与运维手册

因此这一步的价值在于：

> 先把 provider 选择、schema 切换、启动校验做对，再进入真正的数据迁移阶段。


## 相关执行文档

- `docs/postgresql-migration-runbook-v1.md`
