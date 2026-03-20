# Open Model Hub S3 Bucket Ops Runbook v1（2026-03-13）

## 目标

为对象存储直传 / 直下发能力补齐 bucket 侧的最小运维基线，避免代码已经支持 presigned upload/download，但浏览器实际被 CORS、ETag 暴露或 incomplete multipart 堆积问题卡住。

---

## 当前仓库能力

仓库当前已经支持：

- 浏览器直传 multipart upload
- 应用鉴权后短期 presigned download redirect
- `render:s3-bucket-config` 生成 bucket CORS / lifecycle JSON 模板

执行命令：

- `npm run render:s3-bucket-config`

默认输出目录：

- `tmp/s3-bucket-config`

生成文件：

- `tmp/s3-bucket-config/summary.json`
- `tmp/s3-bucket-config/cors.json`
- `tmp/s3-bucket-config/lifecycle.json`

---

## 推荐环境变量

- `ARTIFACT_STORAGE_S3_BUCKET=...`
- `ARTIFACT_STORAGE_S3_REGION=...`
- `ARTIFACT_STORAGE_S3_PREFIX=artifacts`
- `ARTIFACT_STORAGE_S3_ALLOWED_ORIGINS=https://app.example.com,https://preview.example.com`
- `ARTIFACT_STORAGE_S3_CORS_MAX_AGE_SECONDS=300`
- `ARTIFACT_STORAGE_S3_UPLOAD_SIGNED_URL_TTL_SECONDS=600`
- `ARTIFACT_STORAGE_S3_DOWNLOAD_SIGNED_URL_TTL_SECONDS=300`
- `ARTIFACT_STORAGE_S3_ABORT_INCOMPLETE_MULTIPART_DAYS=3`

如果未设置 `ARTIFACT_STORAGE_S3_ALLOWED_ORIGINS`，renderer 会回退到：

- `APP_ORIGIN`
- `NEXT_PUBLIC_APP_ORIGIN`

---

## 为什么需要 bucket CORS

浏览器在 S3 模式下会直接：

- 对 presigned upload part URL 发 `PUT`
- 对下载对象发 `GET`
- 在部分链路中读取响应头里的 `ETag`

因此 bucket CORS 至少应允许：

- methods：`GET`, `HEAD`, `PUT`
- expose headers：至少包含 `ETag`

如果没有暴露 `ETag`，multipart complete 阶段将无法可靠收集 part ETag。

---

## 为什么需要 lifecycle

multipart upload 中途失败时，S3 会保留未完成的 parts。

如果 bucket 没有配置 `AbortIncompleteMultipartUpload` lifecycle rule，会出现：

- 孤儿分片长期堆积
- 存储成本不可控
- 故障排查困难

因此生产 bucket 应显式配置：

- `AbortIncompleteMultipartUpload.DaysAfterInitiation`

并与仓库环境变量：

- `ARTIFACT_STORAGE_S3_ABORT_INCOMPLETE_MULTIPART_DAYS`

保持一致。

---

## 应用建议

生成模板后，可用 AWS CLI 应用：

```bash
aws s3api put-bucket-cors   --bucket "$ARTIFACT_STORAGE_S3_BUCKET"   --cors-configuration file://tmp/s3-bucket-config/cors.json

aws s3api put-bucket-lifecycle-configuration   --bucket "$ARTIFACT_STORAGE_S3_BUCKET"   --lifecycle-configuration file://tmp/s3-bucket-config/lifecycle.json
```

如果你使用的是兼容 S3 的对象存储，请按各 provider 的 CLI / control plane 套用同一策略语义。

---

## 验收清单

- 浏览器可成功直传 multipart parts
- multipart part 响应头可读到 `ETag`
- 下载 redirect URL 可正常访问对象
- bucket 已配置 incomplete multipart lifecycle rule
- bucket CORS origin 与应用 origin 保持一致
