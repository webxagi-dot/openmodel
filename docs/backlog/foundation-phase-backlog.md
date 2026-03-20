# 基础阶段开发 Backlog（建议作为最近 4-6 周主排期）

## 使用方式

本文件基于 `docs/product-grade-roadmap.md` 拆解出最近阶段最值得启动的 backlog。

目标：
- 控制范围
- 保持开发顺序正确
- 让产品逻辑先于页面扩张

默认优先顺序：
1. Catalog 数据库化
2. 完全开源规则引擎
3. 提交流程向导化
4. 详情页首屏重构
5. 部署执行控制台基础能力

---

## Sprint 0：基础建模与边界确认

### 目标
把后续开发会反复依赖的数据边界先定下来。

### Must Have
- [ ] 定义 Resource / ResourceVersion / typed profile 数据模型
- [ ] 定义 Evidence / Evaluation / ReviewVerdict 数据模型
- [ ] 定义 ReleaseUnit / DeploymentRevision / enhanced DeploymentRun 数据模型
- [ ] 输出状态机图：发布、审核、部署
- [ ] 确认 submission 与正式 resource/version 的关系

### 验收标准
- schema 草案评审通过
- 不同团队对核心对象理解一致
- 能明确区分“草稿申请流”和“正式目录对象”

---

## Sprint 1：Catalog 数据库化（Model 优先）

### 目标
先把 model 目录链路切到数据库，形成第一条真实闭环。

### Must Have
- [ ] Prisma schema 新增 Resource / ResourceVersion / ModelVersionProfile
- [ ] seed 把现有 models 样例转成数据库数据
- [ ] `/models` 列表改为数据库读取
- [ ] `/models/[slug]` 详情改为数据库读取
- [ ] 详情页显示 version 信息
- [ ] 未发布版本不可在公开页访问

### Should Have
- [ ] organization 关联资源数量来自数据库
- [ ] model artifacts 来自数据库

### 验收标准
- `/models` 和 `/models/[slug]` 不再依赖样例数据
- 页面支持 published / not found / unpublished 三种路径

---

## Sprint 2：Openness 规则引擎初版

### 目标
把“完全开源”标准做成结构化结果。

### Must Have
- [ ] 定义五大维度状态：code/data/weights/license/reproducibility
- [ ] 定义 blocker 类型
- [ ] 建立 evaluation helper
- [ ] 提交时生成 readiness 结果
- [ ] reviewer 可查看 evaluation 结果
- [ ] 详情页首屏显示 verification summary

### Should Have
- [ ] 自动检查 URL 可达性
- [ ] 自动检查许可证是否缺失
- [ ] 自动检查 checksum 是否缺失

### 验收标准
- 一个资源版本可以被系统判定为 blocked / review_ready / verified_open
- UI 显示“声明”和“验证”差异

---

## Sprint 3：提交流程向导化

### 目标
把大表单改成可管理的发布向导。

### Must Have
- [ ] 多步骤提交流程
- [ ] 自动保存草稿
- [ ] 步骤级 blocker 提示
- [ ] 审核前 readiness check
- [ ] 提交成功后进入组织 workspace 可追踪

### Should Have
- [ ] 自动导入仓库 URL 基础信息
- [ ] 自动生成 slug 建议

### 验收标准
- 用户可中途中断后继续填写
- 用户能清楚看到缺失项而不是只看到报错

---

## Sprint 4：详情页首屏重构

### 目标
让详情页变成判断工具，而不是信息墙。

### Must Have
- [ ] 新增首屏结论卡
- [ ] 显示 fully open / verified / needs evidence 状态
- [ ] 显示最关键 blocker 或风险提醒
- [ ] 显示 deploy ready 状态
- [ ] 显示推荐下一步动作

### Should Have
- [ ] 版本切换入口
- [ ] benchmark 与 artifact 的版本标识

### 验收标准
- 用户在 10 秒内能做出是否继续深入的判断

---

## Sprint 5：部署执行控制台基础版

### 目标
让部署系统不再只是生成命令，而能发起真实执行。

### Must Have
- [ ] 扩展 DeploymentRun 状态机
- [ ] 引入 execute action
- [ ] 打通一种执行器（建议 SSH）
- [ ] 记录步骤时间线与日志摘要
- [ ] 自动更新成功/失败状态
- [ ] `/deployments` 支持查看步骤与错误原因

### Should Have
- [ ] destination 显示 current revision
- [ ] destination 显示 last healthy run

### 验收标准
- 平台内可完成一次真实部署执行
- 执行结果可回显到 UI

---

## 产品/设计并行事项

### 必须同步推进
- [ ] 定义资源详情页首屏信息优先级
- [ ] 定义 submission wizard step 顺序
- [ ] 定义 openness summary 视觉表达
- [ ] 定义部署状态与失败状态文案

### 建议产出
- [ ] 详情页 wireframe v2
- [ ] 发布向导 wireframe v1
- [ ] 部署 run detail wireframe v1

---

## 技术基础事项

### 必须补齐
- [ ] 埋点方案（目录浏览、详情访问、提交转化、部署成功率）
- [ ] 基础错误监控
- [ ] 慢查询与 API 性能观察
- [ ] 权限失败与空态统一处理

---

## 暂缓事项（避免过早发散）

当前阶段建议不要优先做：

- [ ] 复杂推荐系统
- [ ] 大规模 benchmark 排行体系
- [ ] 多云 / Kubernetes 全能力管理
- [ ] 复杂商业化账单体系
- [ ] 过早优化增长玩法

原因：这些都建立在基础数据和发布逻辑已经稳定之上。

---

## 当前建议 owner 划分

### Product / Design
- 路由优先级
- 详情页决策层
- 提交流程向导
- 公开报告表达

### Backend / Data
- 资源版本模型
- 规则引擎
- artifact / evidence 结构
- deployment run 状态机

### Frontend
- 目录数据库读取改造
- 详情页首屏重构
- submission wizard
- deployment run detail

### Infra / Platform
- 对象存储抽象
- 执行器框架
- secrets 管理
- worker / queue 扩展

---

## Definition of Ready

一个任务进入开发前，至少满足：
- [ ] 用户问题清晰
- [ ] 影响页面和 API 明确
- [ ] 数据结构方案明确
- [ ] 验收标准明确
- [ ] 非目标明确

---

## Definition of Done

一个任务完成必须满足：
- [ ] UI 与 API 闭环完成
- [ ] 成功 / 失败 / 空态 / 权限不足完整
- [ ] 数据可追踪
- [ ] 文档已更新
- [ ] 关键路径已验证

---

## 下一步建议

建议现在立即启动下面两件事：

1. 输出 Resource / ResourceVersion / Evidence 的 Prisma 草案
2. 先把 model 目录链路切到数据库

这是后续所有工作最稳的起点。
