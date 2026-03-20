# P0 平台硬化 Backlog（可信平台基础阶段）

## 使用方式

本文件基于：

- `docs/2026-03-12-product-reassessment-v2.md`
- `docs/product-grade-roadmap.md`

目标不是继续扩张页面，而是把项目从“强产品型 Alpha”推进到“可托付的产品级 Beta 基础”。

本阶段唯一主线：

> **先补“能不能托付”，再谈“能不能扩张”。**

默认优先顺序：

1. 安全基线
2. 数据与存储生产化
3. 共享运行时基础设施
4. worker / jobs runtime 收敛
5. openness rule engine v1 设计前置

---

## 关键执行文档

- `docs/security-baseline.md`
- `docs/permission-matrix-v1.md`

---

## 这一阶段的完成定义

只有当以下条件都满足时，本阶段才算完成：

- [ ] 核心写接口具备统一安全策略
- [ ] 项目支持明确的 production infra mode
- [ ] 数据库与对象存储生产切换路径明确
- [ ] rate limit / metrics 不再依赖单进程内存假设
- [ ] worker / jobs 能作为独立后台 runtime 运行
- [ ] openness rule engine v1 已具备可开工设计稿

---

## Workstream A：安全基线

### OMH-P0-001：写接口统一安全策略

**目标**
- 为所有 cookie-based 写接口建立统一的安全校验中间层或 helper

**必须完成**
- [x] 定义受保护写接口清单
- [x] 引入统一 `Origin` / `Referer` 校验策略
- [x] 定义 CSRF 防护方案
- [x] 为登录、提交、讨论、收藏、审核、部署相关写操作接入统一校验
- [ ] 统一 403 / 400 错误结构与审计记录

**验收标准**
- [x] 所有受保护写接口均走统一 helper
- [ ] 非预期来源请求被拒绝并有审计记录
- [x] 文档说明 local / production 的差异化策略

### OMH-P0-002：权限矩阵 v1

**目标**
- 把当前角色判断提升为“角色 + 组织 + 资源动作”矩阵

**必须完成**
- [ ] 输出权限矩阵表
- [ ] 明确 reviewer / org_admin / anonymous / signed-in user 的动作边界
- [ ] 明确 collection / discussion / submission / deployment 的细粒度动作
- [ ] 补齐禁止路径与错误消息规范

**验收标准**
- 新权限矩阵能覆盖现有受保护页面和 API
- 后续新增接口可以直接映射到矩阵，不靠临时判断

### OMH-P0-003：安全基线文档

**目标**
- 给项目建立第一份真正可执行的安全基线

**必须完成**
- [ ] session policy
- [ ] cookie policy
- [ ] CSRF policy
- [ ] audit logging policy
- [ ] privileged route checklist
- [ ] rate limit policy

**验收标准**
- 新接口开发时可按 checklist 自查
- 安全边界不再只靠口头共识

---

## Workstream B：数据与存储生产化

### OMH-P0-004：Postgres 生产切换方案

**目标**
- 从“SQLite 默认现实承载”切换为“SQLite 本地开发、Postgres 生产基线”的双模式

**必须完成**
- [x] 输出环境矩阵：local / preview / production
- [x] 明确 Prisma 在 Postgres 下的兼容项
- [x] 设计迁移顺序与回滚策略
- [x] 补充环境变量说明

**验收标准**
- [x] 团队可以明确知道何时继续用 SQLite，何时必须切 Postgres
- [x] 生产部署说明不再含糊

### OMH-P0-005：对象存储与受保护访问方案

**目标**
- 把 artifact storage 从“本地磁盘”升级为“抽象清晰、可切对象存储”的体系

**必须完成**
- [ ] 明确 local / object storage 双驱动能力边界
- [x] 设计 signed / presigned access 方案
- [ ] 定义 artifact path policy
- [ ] 定义 checksum / metadata / retention 行为

**验收标准**
- artifact 访问控制不再依赖单机文件路径假设
- 对象存储迁移可以作为后续独立任务推进

### OMH-P0-006：production mode 配置收敛

**目标**
- 让“生产模式”成为显式能力，而不是若干环境变量的松散组合

**必须完成**
- [x] 定义 production-required env 清单
- [x] 启动前配置校验
- [x] 为危险配置给出 fail-fast 行为
- [x] README / docs 对齐更新

**验收标准**
- [x] 项目在缺关键生产配置时不能静默启动
- [x] local mode 与 production mode 的边界清晰

---

## Workstream C：共享运行时基础设施

### OMH-P0-007：rate limit 抽象升级方案

**目标**
- 把当前进程内 rate limit 抽象成可替换后端

**必须完成**
- [x] 定义 rate limit provider interface
- [x] 保留 in-memory provider 作为 local mode
- [x] 预留 shared backend provider（如 Redis）接口
- [ ] 统一 headers / error body / metric labels

**验收标准**
- 业务代码不直接依赖进程内 `Map`
- 后续切 shared provider 不需要重改业务路由

### OMH-P0-008：metrics / observability 抽象升级方案

**目标**
- 把当前“单进程统计”升级为更接近生产可观测性的结构

**必须完成**
- [ ] 区分 process-local metrics 与 deploy-wide metrics
- [ ] 明确 logs / metrics / audit 的职责边界
- [ ] 输出最小可观测性清单：request、auth、write action、job、worker、deployment run
- [ ] 明确后续 exporter / aggregation 方案

**验收标准**
- 团队知道哪些指标现在可信，哪些只在单节点内有效
- 后续对接真实监控系统有明确接口边界

---

## Workstream D：worker / jobs runtime 收敛

### OMH-P0-009：worker runtime 模式设计

**目标**
- 把当前“页面驱动 + 手动触发”的 worker 能力升级为独立后台 runtime

**必须完成**
- [x] 定义 web process 与 worker process 的职责边界
- [x] 定义 heartbeat、claim、run、fail 机制（retry 细化待 OMH-P0-010）
- [x] 定义 worker lifecycle 与 shutdown 行为
- [x] 明确 organization-scoped 与 global-scoped job 的执行方式

**验收标准**
- worker 不再依赖手工页面操作才能体现价值
- 独立进程模型清晰可实现

### OMH-P0-010：jobs 处理契约 v1

**目标**
- 让每个后台 job 都具备统一可执行契约

**必须完成**
- [x] job payload schema
- [x] attempt / retry policy
- [x] timeout / cancellation 规则
- [x] result summary / error summary 规范
- [x] audit 与 metrics 接入规范

**验收标准**
- 新 job 类型可按统一契约接入
- 后续扩 executor / webhook outbox 时不用重做基础协议

---

## Workstream E：规则引擎前置设计

### OMH-P0-011：openness rule engine v1 设计稿

**目标**
- 为下一阶段的 verdict engine 准备数据与流程边界

**必须完成**
- [ ] 定义维度：code / data / weights / license / reproducibility
- [ ] 定义 verdict 状态、blocker 类型、waiver 位置
- [ ] 定义 system-generated 与 reviewer-generated 的责任边界
- [ ] 明确接入点：submission、reviewer dashboard、public detail、report

**验收标准**
- 下一阶段可以直接按设计稿进入 schema 与 helper 实现
- 不再只停留在页面表达层

### OMH-P0-012：首屏 verdict 信息架构草案

**目标**
- 把“决策效率”作为产品级能力预埋下来

**必须完成**
- [ ] 定义详情页首屏结论层结构
- [ ] 定义 verified / declared / missing / blocked 的展示逻辑
- [ ] 定义推荐下一步动作
- [ ] 与规则引擎设计保持一致

**验收标准**
- 后续 UI 重构有明确的信息优先级，而不是继续堆信息块

---

## 建议分批推进

## Batch 1（必须最先启动）
- OMH-P0-001 写接口统一安全策略
- OMH-P0-002 权限矩阵 v1
- OMH-P0-003 安全基线文档
- OMH-P0-004 Postgres 生产切换方案
- OMH-P0-006 production mode 配置收敛

## Batch 2（紧接着启动）
- OMH-P0-005 对象存储与受保护访问方案
- OMH-P0-007 rate limit 抽象升级方案
- OMH-P0-008 metrics / observability 抽象升级方案
- OMH-P0-009 worker runtime 模式设计
- OMH-P0-010 jobs 处理契约 v1

## Batch 3（为下阶段预备）
- OMH-P0-011 openness rule engine v1 设计稿
- OMH-P0-012 首屏 verdict 信息架构草案

---

## 暂缓事项

这一阶段不建议优先做：

- [ ] 更多公共页面扩张
- [ ] 新的社区玩法
- [ ] 更复杂 benchmark 表达
- [ ] 更多部署 adapter
- [ ] 大规模 UI 重构
- [ ] 过早服务拆分

原因：这些都不会决定项目能否跨过产品级门槛。

---

## Definition of Ready

任务进入开发前至少满足：
- [ ] 目标问题明确
- [ ] 影响对象明确（页面 / API / 数据 / runtime）
- [ ] 验收标准明确
- [ ] 非目标明确
- [ ] 与安全、审计、权限的关系明确

## Definition of Done

任务完成必须满足：
- [ ] 文档已更新
- [ ] 成功 / 失败 / 权限不足路径完整
- [ ] 审计与日志策略明确
- [ ] 至少一条关键路径被验证
- [ ] 后续扩展边界清晰

