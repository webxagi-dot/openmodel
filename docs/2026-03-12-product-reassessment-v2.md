# Open Model Hub 产品重评 v2（2026-03-12）

## 文档目的

这份文档用于替代口头式结论，把当前项目的真实成熟度、关键短板、优先级顺序、阶段目标和验收标准固定下来，作为接下来一段时间的执行基线。

它回答五个问题：

1. 这个项目现在到底处于什么阶段
2. 哪些部分已经明显领先于一般原型
3. 离“产品级”还差的关键环节是什么
4. 哪些事情必须先做，不能再往后拖
5. 接下来 30 / 60 / 90 天应该怎么推进

---

## 一句话结论

截至 2026-03-12，Open Model Hub 已经不是“概念站”或“高保真原型”，而是一个：

> **产品型 Alpha / pre-beta 平台，前台产品感很强，后台平台化基础已出现，但距离真正可托付的产品级平台仍有明显差距。**

更直白一点：

- **产品表现力** 已经达到较高水平
- **生产可运营性** 仍然只完成了一半左右
- 当前最大的风险已经不再是“做不出页面”，而是：
  - 安全边界不够硬
  - 基础设施仍偏单机
  - 机器集成能力不足
  - 执行控制面还不是真正的控制面
  - openness 规则还没有变成机器可执行平台能力

---

## 当前阶段评级

## 综合评级

- 产品表现力：**8 / 10**
- 工程结构：**7 / 10**
- 平台化潜力：**8 / 10**
- 生产可运营性：**5 / 10**
- 安全与基础设施成熟度：**4.5 / 10**
- 真实组织可托付程度：**5 / 10**

## 阶段判断

当前最准确的标签不是：

- Demo
- Landing page project
- 只有 UI 的 prototype

而是：

- **产品型 Alpha**：可展示、可体验、可做小范围真实演示
- **pre-beta**：已有真实状态流转，但不建议直接承载高价值生产工作负载

---

## 已经做得非常好的部分

## 1. 产品定义清晰，方向有辨识度

Open Model Hub 的定位已经很明确：

- 不只是目录站
- 不只是模型列表
- 不只是开源权重索引
- 而是围绕 **model / dataset / skill / organization / evidence / deployment / community** 的统一开放 AI 基础设施产品

这比大多数“AI 平台原型”清晰很多。

## 2. 数据模型有平台化意识

项目已经不是静态页面驱动，而是存在明确的域模型：

- `Resource`
- `ResourceVersion`
- `Submission`
- `Notification`
- `BackgroundJob`
- `JobWorker`
- `DeploymentDestination`
- `DeploymentRun`
- `Collection`
- `DiscussionThread`

这说明项目的中轴不是页面，而是平台对象。

这点非常关键，因为真正能支撑长期产品迭代的，不是页面数量，而是领域模型是否稳。

## 3. 公开产品面已经接近“可用产品”

以下公共产品面已经形成完整骨架：

- models
- datasets
- skills
- organizations
- collections
- discussions
- reports
- follows / following
- submission
- deployment studio

从产品体验角度看，用户已经能形成清晰 mental model，不是“散页拼装”。

## 4. 工作流开始具备真实状态流转

以下不是假按钮，而是已经有真实 persistence 和状态联动：

- submission 提交
- reviewer 审核
- report publication
- follow / notification
- jobs / workers
- deployment runs
- collection / discussion moderation

这意味着项目已经进入“工作流产品”阶段，而不是内容站阶段。

## 5. 社区层正在对齐主流产品模式

当前社区层已经开始吸收 GitHub / Hugging Face 的成熟模式：

- collections 作为公共策展对象
- discussions 作为资源周围的公共协作面
- follow / watch 作为个性化留存手段
- 分页 `Link` 头、置顶讨论、精选收藏等 moderation 机制

方向是正确的，而且符合最新平台产品路线。

---

## 当前的根本短板

## 1. 安全边界还没有达到产品级

这是当前最需要正视的问题。

现状：

- 已有 cookie session
- 已有鉴权和权限判断
- 已有基础 rate limit

但缺失项仍然明显：

- 写操作未形成系统化 CSRF 防护策略
- 未见统一的 `Origin` / `Referer` 校验
- 还没有完整的安全基线文档与策略矩阵
- 权限模型还偏角色级，而非资源级 / 动作级 / 组织级细粒度策略

这类问题在 demo 阶段可以接受，在产品级阶段不可以接受。

## 2. 运行基础设施仍偏单机原型范式

当前项目在基础设施侧仍明显是“单机可跑”的形态：

- 数据库仍以 SQLite 为默认现实承载方式
- artifact storage 仍是本地磁盘
- rate limit 是进程内 `Map`
- metrics 是进程内内存聚合
- worker / jobs 更像进程内控制台，而不是稳定后台 runtime

这意味着：

- 不能可靠横向扩容
- 不能稳定跨实例共享状态
- 不能承载更高并发和组织级协作
- 故障恢复和多节点一致性都还没过线

## 3. 执行平台方向已经打开，但执行面还不够真实

当前部署模块已经非常接近产品核心价值，但还差最后一跃：

现在更像：

- 蓝图生成器
- 运行记录器
- 状态追踪器

还不是：

- 真实执行控制面
- 可观测部署控制台
- 可回滚、可重试、可诊断、可密钥注入的发布系统

也就是说，方向完全对，但执行层还没有真正落地。

## 4. 机器集成能力不足

如果目标是“平台级产品”，就不能只有 Web UI 和 cookie session。

当前缺少的关键能力：

- API token / service account
- webhook 出站能力
- 外部系统可消费的事件流
- artifact signed URL / presigned access
- 更完整的 machine-to-machine auth 机制

没有这些能力，这个产品就更像“一个很强的操作台”，而不是“生态平台”。

## 5. openness 还主要是产品表达，不是规则引擎

这是战略层面最重要的差距之一。

现在项目已经在页面上表达：

- code
- data
- weights
- licenses
- reproducibility
- evidence

但平台级阶段必须把这些变成：

- 结构化规则
- 自动校验结果
- blocker 分类
- 可追踪审核结论
- 面向公开详情页和审核后台的统一 verdict 引擎

否则产品虽然“看起来强调 openness”，但无法做到真正可验证、可复核、可规模化执行。

---

## 项目现状的重新分类

## 已经基本过线的部分

### A. 产品表面

已经足够强：

- 信息架构
- 页面覆盖面
- 品牌表达
- 多角色产品面
- 社区骨架
- 路由组织与 API 面

### B. 域建模

已经具备平台化基础：

- submission / publication / resource / version
- deployment / destination / run
- jobs / workers / notifications
- collections / discussions / follows

### C. HTTP / 缓存纪律

在同阶段项目里属于较强水平：

- public GET / HEAD / ETag / conditional request
- anonymous vs signed-in cache split
- tag invalidation
- community DTO 边界清晰

## 还没有过线的部分

### A. 安全体系

仍属于“原型增强版”，不是“产品级安全基线”。

### B. 生产基础设施

仍属于“单节点真实可跑”，不是“可规模托管”。

### C. 后台执行系统

仍属于“控制台 + 记录”，不是“真实控制面”。

### D. 自动化信任引擎

仍属于“审核流程 + 页面表达”，不是“规则系统 + verdict engine”。

### E. 机器生态能力

仍属于“面向人操作”，不是“人机协同平台”。

---

## 战略上最值得保留和放大的部分

## 1. Skills 一等公民

这是最值得继续加码的方向。

如果后续做深：

- manifest
- version
- compatibility
- package publishing
- signature verification
- deployment composition

那么 Skills 会成为平台级差异化资产，而不是附属功能。

## 2. 公共社区 + 信任证据 + 执行控制面的结合

这条路线比“单纯做模型目录”更难，但护城河更深。

因为你不是只在回答：

- 这里有什么资源

而是在回答：

- 它是否可信
- 是否 fully open
- 是否能复现
- 是否能部署
- 如何被组织化维护和协作

这是产品级方向里最有价值的组合。

## 3. 单体架构先打透业务

当前没有过早拆微服务是正确的。

在这个阶段，最应该做的是：

- 收敛领域模型
- 打通闭环
- 固化规则
- 补基础设施短板

而不是提前把复杂度转移到服务边界上。

---

## 当前优先级应如何调整

执行文档入口：

- `docs/backlog/p0-platform-hardening-backlog.md`
- `docs/epics/p0-sprint-01-trusted-platform-foundation.md`

## 旧的默认想法（不建议继续）

- 继续堆更多页面
- 继续加更多社区小功能
- 继续美化目录页
- 继续增加一些边缘产品面

这些工作仍有价值，但现在不是最值钱的事。

## 新的正确优先级

### P0：把项目从“能演示”推进到“能托付”

必须优先做：

1. 安全基线
2. 生产基础设施替换
3. 执行控制面真实化
4. openness verdict / 规则引擎

### P1：把项目从“好用后台”推进到“平台产品”

紧随其后做：

1. API token / machine auth
2. webhook / 事件扇出
3. 搜索 / 排序 / 比较能力升级
4. 审核系统结构化
5. post-publish metadata editing

### P2：做增长和生态

在前两者稳定后再做：

1. activity feed
2. reputation / contributor surfaces
3. sharing / embeds
4. richer enterprise admin features
5. broader deployment adapters

---

## 30 / 60 / 90 天建议

## 未来 30 天：产品级底座 Sprint

目标：先补生产 blocker，不再让项目停留在“强原型”。

必须完成：

- Postgres 迁移方案与本地/生产双环境策略
- object storage 抽象补齐与 signed access 方向定稿
- CSRF / Origin 校验策略落地
- 权限矩阵梳理
- metrics / rate limit 从进程内实现升级为可共享基础设施方案
- jobs / workers 的运行方式从“页面控制”转成“可独立执行”

里程碑标准：

- 项目可以明确区分 local demo mode 与 production mode
- 核心写操作具备统一安全策略
- 生产依赖清单不再依赖单机假设

## 未来 60 天：信任与执行中枢 Sprint

目标：让平台真正具备“审核 + 发布 + 部署”中枢能力。

必须完成：

- openness rule engine v1
- verdict / blocker / evidence 审核结构化
- 详情页首屏 verdict 层
- deployment run 执行器与更真实的状态推进
- log / failure / retry / rollback 机制收敛
- artifact evidence 生命周期补全

里程碑标准：

- 用户进入详情页能在第一屏做出判断
- reviewer 的审核从“改状态”升级到“判结论”
- deployment 从“生成蓝图”升级到“真实运行控制”

## 未来 90 天：平台化与生态 Sprint

目标：让产品具备组织级接入和生态外联能力。

必须完成：

- API token / service account
- webhook outbox
- activity feed / notifications fan-out
- search / comparison / ranking 强化
- package publishing / signature verification for skills
- post-publish editing for organizations and resources

里程碑标准：

- 人能用，机器也能用
- 资源是目录对象，也是可订阅、可联动、可集成的平台对象

---

## P0 / P1 / P2 拆解表

| 优先级 | 主题 | 当前状态 | 风险 | 目标 |
| --- | --- | --- | --- | --- |
| P0 | 安全基线 | 有 session / auth / role | 写接口边界不够硬 | 统一 CSRF / Origin / audit / permission 基线 |
| P0 | 数据与存储底座 | SQLite + local storage | 不能稳定生产化 | Postgres + object storage |
| P0 | 运行时基础设施 | rate limit / metrics 为进程内 | 扩容和稳定性不足 | 共享基础设施方案 |
| P0 | Worker / Job runtime | 有页面和数据结构 | 运行方式仍偏原型 | 独立执行与稳定调度 |
| P1 | Openness rule engine | 主要靠页面表达 | 无法规模化验证 | verdict / blocker / evidence 规则系统 |
| P1 | Deployment control plane | 蓝图强，执行弱 | 价值链最后一步不足 | 执行、日志、失败分类、回滚 |
| P1 | Machine integration | 人工操作为主 | 难成平台 | token / webhook / service auth |
| P1 | Discovery & decision | 可浏览，可筛选 | 决策效率不足 | 搜索、排序、比较、首屏 verdict |
| P2 | Community growth | 社区骨架已形成 | 留存/传播不足 | activity feed、reputation、订阅传播 |
| P2 | Enterprise capabilities | 有 workspace / staged SSO | 组织化深度不足 | 更细权限、真实 SSO、治理能力 |

---

## 建议的开工顺序

如果从今天开始连续推进，建议严格按以下顺序：

1. **安全基线文档 + 实施**
2. **Postgres / object storage / shared infra 迁移设计**
3. **worker / jobs runtime 收敛**
4. **openness rule engine v1**
5. **deployment control plane v1**
6. **API token + webhook**
7. **post-publish editing + richer discovery**
8. **community growth loops**

这个顺序的核心逻辑是：

- 先补“能不能托付”
- 再补“能不能规模化判断和执行”
- 最后补“能不能增长和外部扩张”

---

## 不建议现在优先做的事情

以下事情不是没价值，而是优先级应该后移：

- 再加更多静态展示页面
- 继续做边缘型小组件优化
- 先做复杂 benchmark 可视化
- 先扩展太多部署适配器
- 过早做服务拆分
- 过早做重前端重构

因为这些都无法解决当前最大的“产品级门槛”。

---

## 这一阶段的成功标准

当以下条件满足时，才可以说项目从“产品型 Alpha”跨进“产品级 Beta”：

- 核心写操作有明确安全策略和统一基线
- 生产部署不再依赖 SQLite 与本地磁盘
- jobs / workers 可作为真实后台 runtime 稳定执行
- openness verdict 由规则系统产生，而不只是文案表达
- deployment runs 可以执行、观测、重试、回滚
- 机器端具备 token / webhook / artifact secure access 能力
- 搜索、详情页首屏 verdict、审核系统三者形成统一决策闭环

---

## 最终判断

Open Model Hub 现在最难得的地方，不是“功能很多”，而是：

> **它已经拥有成为开放 AI 基础设施平台的骨架。**

真正的风险不是做不大，而是如果继续把精力过多放在“前台更丰富”而不是“后台更可信”，会卡在一个长期停留于“很强原型”的位置。

下一阶段的主命题不再是：

- 还能再做什么页面
- 还能再加什么功能

而应该是：

- 如何让组织真正愿意托付这套系统
- 如何让 verdict 可验证
- 如何让部署与审核成为真实控制面
- 如何让平台既能服务人，也能服务机器

如果做到这一点，这个项目有机会从“优秀产品型开源项目”进一步升级为：

- **真正有平台势能的开放 AI 基础设施产品**

