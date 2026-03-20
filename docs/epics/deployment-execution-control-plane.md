# Epic：部署执行控制台

## Epic 目标

把当前的 deployment studio 从“蓝图生成器 + 运行记录器”升级为真正可用的部署执行控制台，支持：

- 真实执行
- 日志回传
- 状态追踪
- 健康检查
- 重试与回滚
- 环境与 secrets 管理
- 发布版本与运行环境绑定

---

## 当前状态判断

当前部署链路已经很有价值：

- 能生成 model + skill 组合蓝图
- 能生成 bundle / runbook / stack JSON
- 能维护 destinations
- 能记录 deployment runs
- 能更新 run 状态

但仍然缺失真正的“执行闭环”：

- 平台不能代为发起执行
- 平台不能实时拉回日志
- 平台不能自动判断成功/失败
- 平台不能做回滚

所以现在更像“高级部署助手”，还不是“控制台”。

---

## 用户问题

### 运维 / 发布工程师
- 我不想只拿到命令，我想直接执行
- 我不想手动维护运行状态
- 我需要失败原因、日志、健康检查和回滚能力

### 组织管理员
- 我想知道某个环境是否健康
- 我想知道当前上线的是哪个版本
- 我想知道最近一次部署是谁发起的、结果如何

### 开发者
- 我想快速从目录页进入可执行部署，而不是拷贝很多命令手跑

---

## 范围

## In Scope
- deployment target execution framework
- destination secret / env management
- run lifecycle automation
- log capture
- healthcheck result capture
- retries / cancel / rollback
- release version to environment mapping

## Out of Scope
- Kubernetes 全能力编排
- 多云完整 IaC 平台
- 大规模 fleet 管理

---

## 产品目标形态

## 目标体验
用户在部署页完成以下动作：

1. 选择 model version + skill version
2. 选择 deployment destination
3. 预览蓝图与兼容性风险
4. 填写环境变量与 secrets
5. 点击执行部署
6. 看到日志流、健康检查、验证结果
7. 标记成功、失败或自动判定
8. 必要时一键回滚到上一个成功版本

---

## 关键对象

### 1. Environment / Destination
在现有 destination 基础上升级：
- host / kind / port / remotePath
- environment type (`dev` / `staging` / `prod`)
- secret scope
- current release pointer
- latest health state

### 2. ReleaseUnit
一个真正可部署的发布单元。

建议结构：
- modelVersionId
- skillVersionId（可选）
- config snapshot
- generated stack snapshot
- compatibility snapshot

### 3. DeploymentRun
现有已建立，需要继续升级：
- execution mode
- step timeline
- log stream
- healthcheck results
- rollbackOfRunId
- failureCategory
- actor snapshot

### 4. DeploymentRevision
记录某个环境当前上线的版本组合。

---

## 状态机建议

### DeploymentRun 状态
- `queued`
- `preparing`
- `running`
- `verifying`
- `succeeded`
- `failed`
- `canceled`
- `rollback_running`
- `rolled_back`

### Environment 健康状态
- `unknown`
- `healthy`
- `degraded`
- `unhealthy`
- `drifted`

---

## 必做能力

## 1. 执行器框架
支持：
- SSH handoff
- Docker Compose host
- systemd host
- 后续 agent-based runner

要求：
- 每种 adapter 都有统一执行接口
- 执行前 preflight
- 执行后 verify
- 日志标准化

## 2. 日志与步骤时间线
UI 应展示：
- current step
- stdout/stderr 摘要
- preflight result
- healthcheck result
- verify result

## 3. 失败分类
至少分类：
- credentials_error
- network_error
- artifact_missing
- env_invalid
- remote_dependency_missing
- bootstrap_failed
- healthcheck_failed
- verification_failed

## 4. 回滚能力
前提：
- 环境保存最近成功 revision
- 回滚操作有明确目标
- 回滚 run 单独建记录

## 5. Secrets 与变量管理
支持：
- destination-level env template
- required secrets list
- masked values
- 权限控制
- 审计日志

## 6. 版本绑定
部署必须绑定：
- model version
- skill version
- generated blueprint snapshot
- destination snapshot

不能只绑定 slug。

---

## 产品交互要求

## `/deploy`
- 首屏给出推荐部署模式
- 显示兼容性与风险提醒
- 可直接执行而不是只排队记录
- secrets 缺失时明确阻断

## `/deployments`
- 支持列表筛选：status / environment / destination / actor / time range
- 支持打开单次运行详情
- 支持查看日志、步骤、健康检查、回滚按钮

## `/destinations`
- 展示当前 revision
- 展示最近一次成功部署
- 展示健康状态与 drift 状态

---

## API / 系统要求

### 执行 API
- `POST /api/deployments/runs`
- `POST /api/deployments/runs/[id]/execute`
- `POST /api/deployments/runs/[id]/cancel`
- `POST /api/deployments/runs/[id]/rollback`

### 流式 / 轮询 API
- `GET /api/deployments/runs/[id]`
- `GET /api/deployments/runs/[id]/logs`
- `GET /api/deployments/destinations/[id]/health`

### 后台系统能力
- worker / executor queue
- run heartbeat
- step status updates
- log buffering / truncation
- command audit trail

---

## 研发拆分建议

## Phase 1：执行骨架
- 扩展 run 状态机
- 引入 step timeline
- execute API stub
- worker 触发执行

## Phase 2：SSH / Compose 执行器
- preflight
- remote bootstrap
- healthcheck
- verify
- logs

## Phase 3：回滚与 revision
- environment current revision
- rollback action
- rollback run record

## Phase 4：secrets / env 管理
- destination env templates
- secret values
- masked UI
- permission controls

---

## 验收标准

### 产品验收
- 用户可从 `/deploy` 发起一次真实部署
- 平台自动更新 run 状态
- 用户能看到执行日志和失败原因
- 成功部署后 environment 状态更新
- 可以对最近一次成功版本执行回滚

### 技术验收
- 至少一种执行器（建议 SSH）打通闭环
- run 有明确状态机与步骤记录
- 失败和取消路径可验证
- secrets 不以明文暴露在 UI 与日志中

---

## 建议优先级

**优先级：P1，紧跟目录数据库化和规则引擎之后**

这是产品从“有理念的站点”走向“真实可用平台”的关键一步。
