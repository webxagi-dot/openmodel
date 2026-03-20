# Epic：Catalog 数据库化与版本模型

## Epic 目标

把当前以静态样例驱动的公开目录升级为数据库驱动的真实发布系统，支持：

- models / datasets / skills / organizations 的统一资源建模
- draft / review / published / archived 生命周期
- 版本化发布
- 公开目录与后台管理共用同一数据源
- 后续 openness 规则引擎、报告系统、部署系统、社区系统的统一挂载点

---

## 为什么必须先做

如果目录仍然主要依赖静态样例数据，那么以下能力都无法真正成立：

- 提交后自动进入目录
- 资源版本比较
- 版本级部署记录
- 版本级 benchmark
- 审核结论与公开详情页打通
- 社区围绕真实版本协作

这不是一个“技术重构优化项”，而是产品是否成立的基础。

---

## 用户问题

### 发布者
- 我提交了资源，但它不能自然流入公开目录
- 我不能维护版本历史
- 我无法让团队围绕一个真实发布版本协作

### 开发者 / 使用者
- 我看到的内容像样例，不像真实可追踪的发布物
- 我不知道当前页面对应哪个正式版本
- 我无法比较不同版本之间发生了什么变化

### 审核者
- 审核结果与公开资源没有明确的一一映射
- 缺少版本级证据和版本级结论

---

## 范围

## In Scope

- 建立统一资源主表与版本表
- 为 model / dataset / skill 建立公共发布生命周期
- 建立 slug、organization、version、status 的唯一性约束
- 公开目录切换到数据库读取
- 详情页切换到数据库读取
- 版本详情与版本切换
- 发布者草稿与已发布版本的基础分离

## Out of Scope

- 全量搜索引擎优化
- openness 规则引擎细节
- 部署执行器
- 社区活动流
- 企业 SSO / SCIM

---

## 目标数据模型（建议方向）

### 核心对象

#### 1. Resource
统一资源主体，抽象层。

建议字段：
- id
- resourceType (`model` / `dataset` / `skill`)
- slug
- organizationId
- currentPublishedVersionId
- visibility (`private` / `public` / `unlisted`)
- lifecycleStatus (`draft` / `in_review` / `published` / `archived` / `deprecated` / `takedown`)
- createdAt
- updatedAt

#### 2. ResourceVersion
版本主体。

建议字段：
- id
- resourceId
- version
- title
- summary
- description
- changelog
- status (`draft` / `review_ready` / `approved` / `published` / `rejected`)
- releaseNotes
- createdById
- createdAt
- updatedAt
- publishedAt

#### 3. ResourceArtifact
挂载所有版本级工件。

建议字段：
- id
- resourceVersionId
- artifactType
- label
- storagePath / url
- checksum
- sizeBytes
- mimeType
- visibility
- createdAt

#### 4. ResourceMetadata tables
按不同资源类型拆明细表：
- ModelVersionProfile
- DatasetVersionProfile
- SkillVersionProfile

避免把所有类型字段塞入单表。

---

## 产品交互要求

## 目录页
- 所有列表来自数据库
- 支持分页
- 支持按 status / updatedAt / organization 过滤
- 只显示 public 且 published 的版本内容
- 卡片上显示版本号与最近更新时间

## 详情页
- 默认展示当前公开版本
- 支持切换历史版本
- 清晰展示“当前页面对应哪个版本”
- 版本切换后 benchmark / artifacts / deployment / discussions 都应绑定版本

## 组织页
- 显示组织已发布资源数量
- 支持区分 draft、published、archived（后台可见，公开页只见 published）

## 后台页
- 发布者可看到：
  - 草稿版本
  - 待审核版本
  - 已发布版本
  - 归档版本

---

## API 设计要求

### 读取 API
- `GET /api/catalog`
- `GET /api/models/[slug]`
- `GET /api/datasets/[slug]`
- `GET /api/skills/[slug]`
- `GET /api/resources/[type]/[slug]/versions`
- `GET /api/resources/[type]/[slug]/versions/[version]`

### 管理 API
- `POST /api/resources`
- `POST /api/resources/[id]/versions`
- `PATCH /api/resource-versions/[id]`
- `POST /api/resource-versions/[id]/publish`
- `POST /api/resource-versions/[id]/archive`

---

## 研发拆分建议

## Phase 1：数据结构落地
- Prisma schema 新增 Resource / ResourceVersion / typed profiles
- 写 seed migration strategy
- 把现有样例数据映射为 seed 数据

## Phase 2：读取层重构
- 新建 repository / service helpers
- 目录页切库
- 详情页切库
- 组织页切库

## Phase 3：版本视图
- 详情页版本切换
- 版本历史列表
- 当前公开版本标识

## Phase 4：后台写路径
- 发布者新建草稿
- 版本编辑
- 提交审核
- 发布

---

## 主要风险

### 风险 1：一次性把所有资源切库，改动面太大
建议先按顺序推进：
1. model
2. skill
3. dataset
4. organization profile

### 风险 2：旧页面和新页面混用导致状态混乱
建议建立明确策略：
- 公开目录优先迁移 model
- skill 次之
- 迁移完成后再统一清理样例依赖

### 风险 3：版本模型与现有 submission 模型冲突
建议策略：
- submission 作为“发布申请流”
- resource / version 作为“正式目录对象”
- 通过审核后从 submission 派生 published version

---

## 验收标准

### 产品验收
- 发布者提交并审核通过后，可在公开目录看到资源
- 详情页可以切换历史版本
- 每个公开资源都显示清晰版本号
- 目录不再依赖静态样例作为主数据源

### 技术验收
- model 目录和详情页全部来自数据库
- skill 至少有数据库结构可接入
- 版本表具备唯一性和发布状态约束
- 页面和 API 有成功、空态、权限不足、未发布四种状态表现

---

## 建议优先级

**优先级：P0 / 必须先做**

没有这一层，后面的规则引擎、部署控制台、公开报告都只能是“半真半假”的混合状态。
