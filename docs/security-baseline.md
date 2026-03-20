# Open Model Hub 安全基线 v1（2026-03-12）

## 文档目的

这份文档定义 Open Model Hub 在当前单体架构阶段的第一版安全基线。

目标不是一次性做完所有安全能力，而是先明确：

- 当前有哪些已具备的安全措施
- 哪些边界必须立即收紧
- 新接口和新页面应该遵循什么最低标准
- local / preview / production 三种模式的安全策略有何差异

这是一份执行型文档，不是泛泛建议。

---

## 适用范围

本基线适用于：

- 所有 cookie-session 驱动的页面与 API
- 所有受保护读接口
- 所有写接口（`POST` / `PUT` / `PATCH` / `DELETE`）
- 提交、审核、部署、artifact、通知、社区 moderation 相关流程
- worker / jobs / audit / metrics 等内部控制面

---

## 当前已具备的安全基础

截至 2026-03-12，项目已经具备以下安全基础：

- 全局安全响应头
- `HttpOnly` session cookie
- `SameSite=Lax` cookie
- 生产环境 `Secure` cookie
- 基于角色与组织上下文的服务端权限检查
- `lib/request-security.ts` 统一校验 cookie-authenticated 写请求
- 基于 `Origin` / `Referer` / `Sec-Fetch-Site` 的可信写请求拦截与安全日志
- 关键流程的审计事件记录
- 若干高风险写接口的基础 rate limit
- 公私读流量分离与 cache safety 纪律

这意味着项目不是“裸奔原型”，但离产品级安全基线仍有明显差距。

---

## 当前最需要补齐的缺口

### 1. 写接口来源校验已落地，但还缺更强的交互层防护

当前系统已经形成统一的：

- `Origin` 校验
- `Referer` 回退校验
- `Sec-Fetch-Site` 跨站来源阻断
- 对 cookie-authenticated unsafe methods 的统一防护 helper

当前仍需继续补齐：

- 对极高敏感动作的 token / step-up 机制
- machine-to-machine 写路径与 browser session 写路径的边界分离
- 自动化回归审计与 CI 接入，防止新写接口绕过 helper

这仍然属于 P0 主线的一部分。

### 2. 权限矩阵仍偏角色级

当前权限模型已经有基础，但仍偏：

- reviewer vs org_admin
- organization match vs not match

还没有沉淀成完整的：

- 资源级动作矩阵
- 社区 moderation 独立权限
- deployment control plane 细粒度权限
- machine-to-machine auth 边界

### 3. 单机基础设施假设过强

当前：

- rate limit 为进程内内存
- metrics 为进程内内存
- artifact 为本地磁盘
- SQLite 为当前默认现实承载

这对本地开发友好，但不等于生产安全。

---

## 核心安全原则

## 1. 所有状态变更必须默认视为高风险

任何会改变系统状态的请求，包括但不限于：

- 登录 / 登出
- 创建、修改、删除
- 提交审核与状态更新
- 上传 artifact
- 创建部署 / 修改 destination
- 修改通知偏好
- 社区 moderation（pin / feature）

都必须被统一纳入写接口安全策略。

## 2. 所有授权检查必须 fail closed

默认原则：

- 没有 user → 拒绝
- 有 user 但无权限 → 拒绝
- 无法确定组织上下文 → 拒绝
- 无法确定资源归属 → 拒绝
- 无法确定请求来源是否可信 → 拒绝或记录后逐步转拒绝

## 3. 服务端是唯一可信授权边界

客户端 UI 可隐藏按钮，但不能代表授权结果。

真正的授权边界只存在于：

- Route handler
- 服务端 action / helper
- 数据查询过滤边界

## 4. 安全事件必须可追踪

以下事件必须具备日志或审计记录：

- 登录成功 / 失败 / 限流
- 权限拒绝
- 敏感写操作
- deployment 与 worker 控制动作
- reviewer moderation 动作
- artifact 访问拒绝 / 缺失 / 失败

---

## 写接口安全策略 v1

## 受保护方法范围

以下方法默认纳入受保护写接口范围：

- `POST`
- `PUT`
- `PATCH`
- `DELETE`

如果未来存在会改变状态的 `GET`，应视为设计缺陷，默认禁止。

## 来源校验策略

对于 cookie-authenticated 的受保护写接口：

### Production
- 优先校验 `Origin`
- 如 `Origin` 缺失，则回退校验 `Referer`
- 若两者都缺失，默认拒绝，并记录安全日志
- 校验必须是**完整 origin 匹配**，不能做宽松子串匹配
- 在反向代理后，target origin 必须来自可信服务端配置，而不是盲信客户端头

### Preview
- 默认沿用 production 策略
- 如部署平台注入头部有差异，必须在平台文档中显式说明

### Local development
- 允许对 `localhost` / `127.0.0.1` 的开发来源做受控放宽
- 仍建议保留 helper，只是规则更宽松

## 工程化执行

- 统一 helper 位于 `lib/request-security.ts`
- 所有 `app/api` 下的 `POST` / `PUT` / `PATCH` / `DELETE` 路由都必须接入 `enforceTrustedWriteRequest`
- 每轮安全改动后运行 `npm run audit:trusted-writes`，静态审计新增写接口是否绕过防线

## CSRF 策略

v1 建议采用：

- `Origin` / `Referer` 验证为主
- `SameSite` cookie 作为 defense-in-depth
- 对高度敏感动作预留 token 化或交互确认升级点

v1 不要求立刻给所有表单加同步 token，但必须先完成统一来源校验。

---

## Session / Cookie 策略

## 当前要求

- session cookie 必须 `HttpOnly`
- production 下必须 `Secure`
- 默认 `SameSite=Lax`
- cookie `Path=/`
- 禁止为 session cookie 设置宽泛 `Domain`

## 下一阶段建议

- 生产环境优先考虑 `__Host-` 前缀 cookie
- 评估缩短 session 生命周期与 rotation 策略
- 对高敏感管理动作考虑 step-up protection

---

## 授权策略

## 当前模式

当前项目采用：

- 角色：`reviewer` / `org_admin`
- 组织上下文匹配
- 受保护页面与 API 的服务端校验

## v1 要求

- 所有受保护路由必须在服务端显式授权
- 权限判断必须与对象归属绑定
- 不能只检查“是否登录”
- 不能只检查“是不是 reviewer”而不检查动作语义
- 社区 moderation、部署执行、identity 管理应逐步拆出独立动作权限

## 拒绝策略

- 未登录：返回 `401`
- 已登录但无权限：返回 `403`
- 不暴露不必要的对象存在性信息
- 必要时同时记录 audit / structured log

---

## 日志与审计策略

## Structured logs

结构化日志应覆盖：

- request id
- route
- method
- status
- actor id（若有）
- organization id（若有）
- duration
- result / error summary

## Audit trail

审计记录应重点覆盖：

- auth 事件
- reviewer 审核动作
- deployment 控制动作
- workspace / identity 管理动作
- 社区 moderation 动作
- artifact 重要访问与失败事件

## 数据最小化

日志与审计中：

- 不记录明文密码
- 不记录 secrets
- 不记录不必要的敏感 payload
- 对错误上下文做必要脱敏

---

## Rate limit 策略

## 当前策略

当前高风险写接口已具备基础 rate limit，但实现仍是单进程内存模型。

## v1 要求

- 登录必须限流
- 提交、回复、上传、关键控制动作应限流
- 限流返回必须带标准 headers
- 审计与 metrics 应能区分限流拒绝

## 非目标

本阶段不要求立刻完成 Redis 等共享后端接入，但必须抽象出 provider 边界。

---

## Artifact / File 安全策略

- 必须对存储路径做规范化与目录穿越防护
- artifact 下载必须经过授权判断
- 上传后必须记录 checksum
- 后续迁移对象存储时，访问控制不能退化为裸公开 URL

---

## Production 模式最低要求

进入 production mode 前，至少应满足：

- [ ] session cookie 策略符合要求
- [ ] 所有受保护写接口接入统一来源校验 helper
- [ ] 所有受保护路由具备显式服务端授权
- [x] 关键安全事件有日志 / 审计
- [x] rate limit provider 已具备抽象边界
- [x] 对象存储与数据库生产依赖明确

---

## 新接口安全检查清单

新接口合并前至少回答：

- [ ] 这是读接口还是写接口
- [ ] 是否依赖 cookie session
- [ ] 是否需要 `Origin` / `Referer` 校验
- [ ] 是否需要 rate limit
- [ ] 是否需要 audit event
- [ ] 是否有对象级授权判断
- [ ] 是否有成功 / 失败 / 权限不足路径
- [ ] 是否会泄露不必要的对象存在性信息
- [ ] 是否会写入敏感日志

---

## 建议实施顺序

### Phase 1
- 统一写接口安全 helper
- 权限矩阵 v1
- 安全基线文档固化

### Phase 2
- 接入高风险路由：session / submissions / artifacts / deployment / moderation
- production config fail-fast

### Phase 3
- shared rate limit provider
- 更细粒度动作权限
- token / machine auth 基线

---

## 参考资料

以下资料已于 2026-03-12 核对：

- OWASP CSRF Prevention Cheat Sheet  
  <https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html>
- OWASP Authorization Cheat Sheet  
  <https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html>
- OWASP Logging Cheat Sheet  
  <https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html>
- `docs/production-infra-mode.md`
- `docs/rate-limit-provider-v1.md`
- `docs/database-provider-rollout-v1.md`
- `docs/postgresql-migration-runbook-v1.md`
- MDN `Set-Cookie` reference  
  <https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Set-Cookie>

