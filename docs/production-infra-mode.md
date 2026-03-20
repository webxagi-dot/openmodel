# Open Model Hub Production Infra Mode v1（2026-03-13）

## 为什么需要显式 mode

Open Model Hub 目前仍处在：

- SQLite 默认现实承载
- artifact 已支持 local / S3-compatible 双驱动，并在 S3 模式下默认走直传 multipart upload + 短期 signed download redirect
- rate limit / metrics 仍偏单进程

因此“生产模式”不能再靠 `NODE_ENV=production` 这种隐式状态推断，而要由产品自己显式声明运行边界。

当前采用：

- `OMH_RUNTIME_MODE=local`
- `OMH_RUNTIME_MODE=preview`
- `OMH_RUNTIME_MODE=production`

---

## 模式矩阵

### `local`
- 用于本地开发与单机演示
- 默认允许 SQLite 与本地 artifact storage
- 可信写请求校验对 loopback 缺失头做受控放宽

### `preview`
- 用于预发、内部验收、临时 review 环境
- 默认沿用 production 风格的写请求来源校验
- 建议显式设置 `APP_ORIGIN`

### `production`
- 用于真实对外服务
- 启动前必须通过 runtime config 校验
- 对危险单机依赖默认 fail-fast

---

## Production 最低 required env

进入 `OMH_RUNTIME_MODE=production` 前，至少应满足：

- `OMH_RUNTIME_MODE=production`
- `OMH_DATABASE_PROVIDER=sqlite|postgresql`
- `APP_ORIGIN=https://...`
- `DATABASE_URL=...`
- `ARTIFACT_STORAGE_DRIVER=local|s3`
- `OMH_RATE_LIMIT_PROVIDER=memory`（当前默认 provider，仍仅适合单机）
- `NEXT_PUBLIC_APP_ORIGIN` 如果设置，必须与 `APP_ORIGIN` 完整匹配

当前校验还会检查：

- `OMH_ALLOWED_ORIGINS` 中的 origin 必须可解析
- `OMH_DATABASE_PROVIDER` 必须与 `DATABASE_URL` 的协议匹配
- PostgreSQL 模式必须生成 provider-specific Prisma Client
- `ARTIFACT_STORAGE_DRIVER=s3` 时必须配置 bucket / region（以及按需的 endpoint / credentials）
- S3 模式建议分离 upload/download signed URL TTL，并声明 incomplete multipart lifecycle 天数
- bucket CORS / lifecycle 需要与对象存储直传策略对齐
- `OMH_RATE_LIMIT_PROVIDER=memory` 在 production 会给出 process-local 警告
- `METRICS_PUBLIC_READ=true` 会给出生产警告
- `LOG_LEVEL=debug` 会给出生产警告

---

## 当前 fail-fast 规则

在 `production` 模式下，以下情况会阻止服务启动：

- 缺失 `OMH_RUNTIME_MODE` 且以 production server 启动
- `APP_ORIGIN` 缺失、非法，或未使用 `https`
- `NEXT_PUBLIC_APP_ORIGIN` 与 `APP_ORIGIN` 不一致
- `DATABASE_URL` 缺失
- `DATABASE_URL` 仍为 SQLite / `file:` 路径
- `ARTIFACT_STORAGE_DRIVER` 仍为 `local`
- `ARTIFACT_STORAGE_DRIVER=s3` 但缺 bucket / region 或 credentials 配置不完整
- `ARTIFACT_STORAGE_S3_SIGNED_URL_TTL_SECONDS` / `ARTIFACT_STORAGE_S3_UPLOAD_SIGNED_URL_TTL_SECONDS` / `ARTIFACT_STORAGE_S3_DOWNLOAD_SIGNED_URL_TTL_SECONDS` 非法
- `ARTIFACT_STORAGE_S3_ABORT_INCOMPLETE_MULTIPART_DAYS` 非法

---

## 临时逃生阀

在 P0-004 / P0-005 还没完成前，如必须以单机方式短期运行 production server，可显式设置：

- `OMH_ALLOW_UNSAFE_SINGLE_NODE_PRODUCTION=true`

这只应作为短期应急开关，不应成为正式生产基线。开启后：

- SQLite / local artifact storage 不再阻止启动
- 系统会输出 warning 日志，提醒当前仍处于不安全单机形态

---

## 当前实现位置

- 启动校验：`instrumentation.ts`
- 校验逻辑：`lib/runtime-env.ts`
- 可信写请求保护：`lib/request-security.ts`
- 独立 worker runtime：`scripts/run-worker.mjs`
- worker / jobs 运行说明：`docs/worker-runtime-v1.md`
- jobs 执行契约：`docs/jobs-contract-v1.md`

---

## 当前已知限制

这份 mode 文档不意味着生产底座已经完成，当前仍有两个明确限制：

- PostgreSQL / S3 基础双驱动已落地，但仍需要真实生产环境 rehearsal
- presigned direct access、retention policy 与生命周期治理仍属于 P0-005 后续阶段

因此当前 production mode 的意义是：

> 先让危险配置不能再“看起来像生产”，再逐步把真正的生产底座补齐。
