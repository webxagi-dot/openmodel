# Open Model Hub 权限矩阵 v1（2026-03-12）

## 文档目的

这份文档把当前项目中的权限语义整理成可执行矩阵，作为：

- 服务端授权实现的对照表
- 新接口开发时的决策依据
- 后续拆分更细粒度权限的起点

本文件先描述 **v1 当前目标态**，其中一部分已经实现，另一部分是下一步应收敛到的方向。

---

## 角色定义

### Anonymous
- 未登录访问者

### Signed-in User
- 已登录但不具备 reviewer / org-admin 权限的普通用户
- 当前系统里几乎没有作为独立产品角色完整开放出来，但为后续扩展保留

### Org Admin
- 组织管理员
- 对本组织 workspace 与相关对象具备管理能力

### Reviewer
- 平台审核者
- 对全平台审核、报告、作业、指标、部分 moderation 具备更高权限

---

## 组织上下文规则

### Same Organization
当动作与某个 organization 绑定时：
- `org_admin` 仅能管理本组织对象
- `reviewer` 可跨组织执行审核类动作

### No Organization Context
当对象是全平台控制面对象时：
- reviewer 通常拥有读取或执行权限
- org_admin 通常无全平台权限，除非动作明确属于其组织空间

---

## 当前 canonical permission keys

当前代码中的基础权限键：

- `submission.read`
- `submission.status.update`
- `submission.assign`
- `submission.report.publish`
- `submission.artifact.upload`
- `workspace.read`
- `workspace.manage`
- `notification.read`
- `job.read`
- `job.enqueue`
- `job.run`
- `identity.manage`
- `reminder.run`
- `metrics.read`

这套权限已经能支撑基础控制面，但对社区 moderation、deployment control、machine auth 仍不够细。

---

## 矩阵总览

| 域 | 动作 | Anonymous | Signed-in User | Org Admin（同组织） | Reviewer |
| --- | --- | --- | --- | --- | --- |
| Catalog | 浏览 public catalog | ✅ | ✅ | ✅ | ✅ |
| Catalog | 访问 public detail | ✅ | ✅ | ✅ | ✅ |
| Community | 浏览 public collections/discussions | ✅ | ✅ | ✅ | ✅ |
| Community | follow / watch | ❌ | ✅ | ✅ | ✅ |
| Community | 创建 collection | ❌ | ✅ | ✅ | ✅ |
| Community | 编辑自有 collection | ❌ | ✅（仅自有） | ✅（仅自有） | ✅（仅自有，除 moderation 外） |
| Community | 创建 discussion / reply | ❌ | ✅ | ✅ | ✅ |
| Community | feature collection | ❌ | ❌ | ❌ | ✅ |
| Community | pin / unpin discussion | ❌ | ❌ | ❌ | ✅ |
| Submission | 创建 submission | ❌ | ✅（受产品策略控制） | ✅ | ✅ |
| Submission | 查看本组织 submission | ❌ | ❌ | ✅ | ✅ |
| Submission | 更新审核状态 | ❌ | ❌ | ❌ | ✅ |
| Submission | 分配 reviewer | ❌ | ❌ | ❌ | ✅ |
| Submission | 发布 report | ❌ | ❌ | ❌ | ✅ |
| Submission | 上传 artifact | ❌ | ❌ | ✅ | ✅ |
| Workspace | 查看本组织 workspace | ❌ | ❌ | ✅ | ✅ |
| Workspace | 管理本组织 workspace | ❌ | ❌ | ✅ | ❌ |
| Deploy | 查看本组织 destinations/runs | ❌ | ❌ | ✅ | 视组织上下文而定 |
| Deploy | 管理本组织 destinations | ❌ | ❌ | ✅ | 视组织上下文而定 |
| Deploy | 创建本组织 deployment run | ❌ | ❌ | ✅ | 视组织上下文而定 |
| Jobs | 查看全平台 jobs/workers | ❌ | ❌ | ❌ | ✅ |
| Jobs | 运行全平台 jobs | ❌ | ❌ | ❌ | ✅ |
| Identity | 管理 identity providers | ❌ | ❌ | ❌ | ✅ |
| Notifications | 读取本组织/个人通知 | ❌ | ✅（后续扩展） | ✅ | ✅ |
| Metrics | 读取内部 metrics | ❌（除显式公开） | ❌ | ❌ | ✅ |

---

## 分域说明

## 1. Catalog / Public Resources

### Public read
- models / datasets / skills / organizations / collections / discussions / public reports 对所有人开放读取

### Private or draft objects
- 未公开资源不能通过 public route 泄露
- 组织内对象必须由服务端显式按组织归属过滤

---

## 2. Community

### Follow / Watch
- 需要登录
- follow 是用户级动作，不依赖 reviewer 身份

### Collection ownership
- collection 编辑权限首先取决于 owner
- reviewer 不应默认拥有“任意编辑他人 collection”的能力
- reviewer 的额外能力应通过独立 moderation 动作表达，而不是混入 ownership

### Community moderation
当前建议明确拆分为独立语义：

- `community.collection.feature`
- `community.discussion.pin`
- 后续可扩展：
  - `community.discussion.lock`
  - `community.discussion.hide`
  - `community.collection.moderate`

v1 可以先继续映射到 reviewer，但代码层面应逐步显式化。

---

## 3. Submission / Review

### Org Admin
- 可创建 submission
- 可读取本组织 submission
- 可上传与组织发布相关 artifact
- 不可更新审核状态
- 不可分配 reviewer
- 不可发布 public trust report

### Reviewer
- 可跨组织读取 submission
- 可更新审核状态
- 可分配 reviewer
- 可发布 report
- 可执行与 submission 相关的平台审核动作

---

## 4. Workspace / Organization Operations

### Workspace read
- reviewer 可读
- 同组织 org_admin 可读

### Workspace manage
- 仅同组织 org_admin 可管理
- reviewer 不应默认拥有组织日常运营管理权限，除非未来显式引入 break-glass 管理能力

---

## 5. Deployment Control Plane

当前系统里 deployment 相关权限仍主要借助 workspace 管理权限表达。

v1 目标态建议逐步拆成：

- `deployment.destination.read`
- `deployment.destination.manage`
- `deployment.run.read`
- `deployment.run.create`
- `deployment.run.execute`
- `deployment.run.cancel`
- `deployment.run.rollback`

当前阶段可继续以 `workspace.manage` 为主，但下一步不建议长期混用。

---

## 6. Jobs / Workers / Identity / Metrics

### Reviewer
- 可查看 jobs
- 可运行 jobs
- 可查看 workers
- 可管理 identity provider
- 可读取内部 metrics

### Org Admin
- 默认不具备全平台 jobs / workers / metrics / identity 管理权限
- 若未来开放组织级 worker / job，需要单独建权限，不应直接复用 reviewer 权限

---

## 当前发现的权限模型缺口

### 1. 社区 moderation 复用 reviewer 审核权限
当前 community moderation 仍借用 reviewer 审核能力语义，这是可运行但不够清晰的。

### 2. Deployment control 仍偏 workspace.manage 语义
这会让 deployment control plane 难以继续细化。

### 3. 普通 signed-in user 角色仍较弱
随着 follow、discussion、collection 等能力增强，普通登录用户应逐步从“隐含角色”升级为显式产品角色。

---

## 实施要求

新接口开发时，必须明确：

- 它属于哪个域
- 它是读动作还是写动作
- 它是 ownership 动作还是 moderation 动作
- 它是否绑定 organization
- 它是否应为 reviewer 独占动作
- 它是否值得拆成独立 permission key

如果答不清楚，不应直接编码。

---

## 下一步建议

### Step 1
- 保留当前 `lib/auth.ts` 作为 canonical implementation
- 补全矩阵文档与路由映射

### Step 2
- 把 community moderation 权限拆显式
- 把 deployment permission 拆显式

### Step 3
- 为普通 signed-in user 增加显式权限边界
- 为 machine auth 设计独立权限模型

