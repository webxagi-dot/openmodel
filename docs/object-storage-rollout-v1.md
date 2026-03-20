# Open Model Hub Object Storage Rollout v1（2026-03-13）

## 目标

把 artifact storage 从“单机磁盘路径”推进为“local / S3-compatible 双驱动”的可执行基线，为后续 signed access、对象生命周期与多环境迁移打底。

---

## 当前实现

当前仓库已经具备：

- `ARTIFACT_STORAGE_DRIVER=local|s3`
- local driver：继续使用 `storage/artifacts`
- s3 driver：通过 AWS SDK v3 对接 S3-compatible object storage
- 上传、下载、checksum 巡检、health probe 统一走 `lib/storage.ts`
- S3 模式下，上传通过 presigned multipart direct upload，下载通过短期 presigned redirect
- `getSignedArtifactReadUrl(...)` 已用于 S3 模式下的短期 presigned download redirect

当前相关文件：

- `lib/storage.ts`
- `lib/runtime-env.ts`
- `app/api/artifacts/[id]/route.ts`
- `app/api/submissions/[id]/artifacts/route.ts`
- `app/api/health/route.ts`

---

## 推荐环境变量

### Local
- `ARTIFACT_STORAGE_DRIVER=local`
- `ARTIFACT_STORAGE_ROOT=storage/artifacts`

### S3-compatible
- `ARTIFACT_STORAGE_DRIVER=s3`
- `ARTIFACT_STORAGE_S3_BUCKET=...`
- `ARTIFACT_STORAGE_S3_REGION=...`
- `ARTIFACT_STORAGE_S3_PREFIX=artifacts`（可选）
- `ARTIFACT_STORAGE_S3_ENDPOINT=https://...`（S3-compatible / self-hosted 可选）
- `ARTIFACT_STORAGE_S3_FORCE_PATH_STYLE=true|false`（MinIO / 某些兼容实现常用）
- `ARTIFACT_STORAGE_S3_ACCESS_KEY_ID=...` 与 `ARTIFACT_STORAGE_S3_SECRET_ACCESS_KEY=...`（如不使用 IAM / workload identity）
- `ARTIFACT_STORAGE_S3_SIGNED_URL_TTL_SECONDS=300`（共享回退值，可选）
- `ARTIFACT_STORAGE_S3_UPLOAD_SIGNED_URL_TTL_SECONDS=600`（上传分片 URL，可选）
- `ARTIFACT_STORAGE_S3_DOWNLOAD_SIGNED_URL_TTL_SECONDS=300`（下载 redirect URL，可选）
- `ARTIFACT_STORAGE_S3_ABORT_INCOMPLETE_MULTIPART_DAYS=3`（运维声明值，建议与 bucket lifecycle 对齐）

---

## 当前路径策略

artifact 逻辑路径统一为：

- `<submissionId>/<artifactId>-<sanitized-file-name>`

当 driver 为 S3 时：

- 数据库存储 `storagePath`
- 实际对象 key 为 `<prefix>/<storagePath>` 或直接 `<storagePath>`

这样可以保证：

- local / object storage 在数据库层复用同一逻辑路径
- 后续迁移时不需要重写业务级 artifact 引用

---

## 访问策略

当前上传 / 下载入口仍统一由应用生成和鉴权：

- 上传准备：`/api/submissions/[id]/artifacts/direct`
- 下载入口：`/api/artifacts/[id]`

当前行为：

- `local` driver：上传 / 下载都继续经过应用进程
- `s3` driver + upload：应用鉴权后创建 multipart upload，会话和分片 URL 由浏览器直传对象存储
- `s3` driver + `GET` download：应用完成鉴权后返回 `307`，跳转到短期 presigned URL
- `s3` driver + `HEAD` download：应用仍直接返回 metadata，便于保留审计与缓存控制

这样做的好处是：

- 现有鉴权、审计、指标与缓存语义不需要重写
- 大文件上传 / 下载不再长期占用 web 进程带宽
- local 与 S3 可以共用同一业务入口

---

## 生产建议

- public / private artifact 在 S3 模式下都使用短期 presigned URL；应用层 redirect 响应默认 `no-store`，避免缓存泄漏临时凭证
- 上传分片 URL 与下载 redirect URL 现在可分别设置 TTL；未显式设置时回退到 `ARTIFACT_STORAGE_S3_SIGNED_URL_TTL_SECONDS`
- 生产 bucket 应配置 AbortIncompleteMultipartUpload lifecycle rule，并与 `ARTIFACT_STORAGE_S3_ABORT_INCOMPLETE_MULTIPART_DAYS` 保持一致
- private artifact 应维持短 TTL、按请求签名
- bucket / prefix 应启用最小权限策略
- checksum 仍以应用侧 `sha256` 为准，避免依赖 provider-specific ETag 语义

---

## 官方路线参考

- AWS SDK for JavaScript v3 S3 examples
- AWS S3 presigned URL official examples
- Prisma / runtime 生产模式文档（与对象存储 fail-fast 规则协同）


## 相关执行文档

- `docs/s3-bucket-ops-runbook-v1.md`
