# Sprint 01：可信平台基础（Trusted Platform Foundation）

## Sprint 定位

这是重评后的第一个真正 P0 sprint。

它不追求页面数量增长，也不追求功能表面继续膨胀，而是专注完成一件事：

> **把 Open Model Hub 从“强产品型 Alpha”推进到“可以开始托付”的平台基础状态。**

建议周期：**2-3 周**

---

## Sprint 北极星目标

Sprint 结束时，团队应能明确回答：

1. 生产模式下的安全边界是什么
2. 生产模式下的数据与存储依赖是什么
3. worker / jobs 应该如何稳定运行
4. 下一阶段的规则引擎和 verdict 层如何接入

如果这些问题仍然说不清，这个 sprint 就不算成功。

---

## Sprint In Scope

### 主线 A：安全基线
- 写接口统一安全策略
- 权限矩阵 v1
- 安全基线文档

关键文档：
- `docs/security-baseline.md`
- `docs/permission-matrix-v1.md`

### 主线 B：生产基础设施边界
- Postgres 生产切换方案
- 对象存储访问方案
- production mode 配置收敛

### 主线 C：共享运行时抽象
- rate limit provider 抽象
- observability 边界梳理

### 主线 D：后台 runtime 收敛
- worker runtime 模式设计
- jobs 契约 v1

### 主线 E：下阶段前置设计
- openness rule engine v1 设计稿
- 首屏 verdict 信息架构草案

---

## Sprint Out of Scope

本 sprint 不做：

- 大规模 UI 重构
- 新页面扩张
- benchmark 新系统
- 更多社区小功能
- 更复杂 deployment adapter 扩展
- 微服务拆分

这些都不是当前最值钱的动作。

---

## Sprint 交付物

### 必须交付
- [ ] `security-baseline` 文档
- [ ] 权限矩阵文档
- [x] production infra mode 文档
- [ ] worker runtime / jobs contract 文档
- [ ] openness rule engine v1 设计稿
- [ ] 首屏 verdict IA 草案

### 建议同时交付
- [x] shared rate limit interface 初版实现
- [x] production config 校验初版实现
- [ ] 安全 helper 接入第一批高风险写接口

---

## 建议任务拆分

## Track 1：Security

### Must Have
- [ ] 盘点所有 cookie-based 写接口
- [ ] 形成统一安全 helper 设计
- [ ] 输出 CSRF / Origin 校验策略
- [ ] 输出权限矩阵 v1
- [ ] 完成安全基线文档

### Stretch
- [ ] 给最高风险接口先接入统一 helper

### 验收标准
- 团队对“哪些请求必须被拒绝”有统一结论
- 新写接口不再各自发明安全逻辑

---

## Track 2：Production Infra

### Must Have
- [x] 明确 local / preview / production 环境矩阵
- [ ] 定义 Postgres 切换与迁移顺序
- [ ] 定义对象存储与 signed access 方案
- [x] 定义 production required env 列表

### Stretch
- [ ] 增加启动时配置校验

### 验收标准
- 生产模式依赖项清晰
- 本地开发与生产部署的边界不再模糊

---

## Track 3：Runtime Foundation

### Must Have
- [ ] rate limit provider interface
- [ ] observability 分层说明（logs / metrics / audit）
- [ ] worker process 与 web process 边界
- [ ] jobs contract v1

### Stretch
- [ ] worker heartbeat / claim / retry 状态图

### 验收标准
- 团队不再把当前进程内能力误认为生产级能力
- 后续接 Redis / metrics exporter / background runner 有明确插口

---

## Track 4：Next-stage Design

### Must Have
- [ ] openness 维度 / verdict / blocker 模型
- [ ] reviewer 与系统自动结果的边界
- [ ] 首屏 verdict 信息结构
- [ ] 与 submission / report / detail page 的接入点说明

### 验收标准
- Sprint 02 可以直接进入 schema + helper + UI 实作

---

## 每周检查点建议

## Week 1
- 安全基线初稿
- 权限矩阵初稿
- production mode 环境矩阵初稿
- worker runtime 结构草图

## Week 2
- Postgres / object storage / rate limit / metrics 方案收敛
- jobs contract v1 收敛
- openness rule engine v1 设计稿完成
- 首屏 verdict IA 草案完成

## Week 3（若需要）
- 统一安全 helper 初版接入
- production config 校验初版接入
- 文档 / README / roadmap 对齐

---

## Sprint 风险

### 风险 1：继续被页面需求打断
**应对**：明确本 sprint 不接受页面扩张型插单

### 风险 2：讨论很多，落地很少
**应对**：每条主线必须产出可执行文档或代码骨架，不接受纯结论

### 风险 3：安全与基础设施方案过度设计
**应对**：坚持“单体先打透、接口先抽象、provider 后替换”的原则

---

## Sprint 成功标准

只有同时满足以下条件，Sprint 01 才算成功：

- [ ] 已有一份可执行的安全基线，而不是口头共识
- [ ] 已明确 production infra mode，而不是继续默认单机现实
- [ ] 已明确 worker / jobs 的真正运行形态
- [ ] 已为 openness verdict engine 铺好下一阶段设计边界
- [ ] 团队知道下一 sprint 应该直接实现什么，而不是重新争论方向

---

## Sprint 结束后的直接下一步

Sprint 01 完成后，建议立即启动 Sprint 02：

> **Openness Verdict & Trusted Release Core**

目标：
- schema 落地
- evaluation helper 落地
- reviewer 结构化 verdict 落地
- public detail 首屏 verdict 层落地

