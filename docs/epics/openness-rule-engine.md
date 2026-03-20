# Epic：完全开源规则引擎

## Epic 目标

把“必须完整开源（代码、训练数据、权重）”从品牌立场升级为平台级执行规则，形成：

- 可计算的 openness readiness
- 可分项验证的 evidence 状态
- 可驱动审核的 blocker 列表
- 可公开展示的信任结论

---

## 为什么这是平台护城河

很多平台只是允许发布者“声明自己开源”。

而本产品的核心价值是：

> 平台本身能够判断一个资源是否真正满足“完整开源”的最低标准。

如果这一点做不出来，平台与普通目录站没有本质差异。

---

## 用户问题

### 开发者 / 使用者
- 我不信任“自称 fully open”的资源
- 我需要知道哪些项是真的验证过，哪些只是发布者声称
- 我需要知道缺口在哪里

### 审核者
- 我需要标准化检查，不希望每次靠经验手工判断
- 我需要 blocker 自动归类
- 我需要生成可复用报告

### 发布者
- 我希望系统明确告诉我还缺什么，而不是只说审核没通过

---

## 范围

## In Scope
- 定义 openness 五大维度
- 建立 evidence item 数据结构
- 建立自动校验结果模型
- 建立 reviewer verdict 模型
- 建立 readiness / trust / publish eligibility 输出
- 把规则结果挂到提交流程、审核工作台、公开详情页、公开报告中

## Out of Scope
- 全自动内容真实性验证
- 复杂法律风险判断自动化
- 企业级合规审查

---

## 五大核心维度

### 1. Code
必须覆盖：
- training code
- post-training / alignment code
- tokenizer / preprocessing code
- inference / serving stack
- eval harness（至少可运行）

### 2. Data
必须覆盖：
- 训练数据本体，或
- 可复现的数据 recipe
- provenance / lineage
- 数据 license
- 数据可获取性说明

### 3. Weights
必须覆盖：
- 主 checkpoint
- 版本标识
- 下载地址
- checksum
- 格式说明
- 使用约束说明

### 4. License
必须覆盖：
- code license
- data license
- weights license
- 三者边界清晰

### 5. Reproducibility
必须覆盖：
- 训练配置
- 基础硬件说明
- seeds / randomness policy
- benchmark 或验证方法
- 预期复现偏差说明

---

## 建议状态模型

### 分项验证状态
- `missing`
- `declared`
- `auto_verified`
- `review_verified`
- `rejected`
- `waived`

### 版本级 readiness 状态
- `incomplete`
- `needs_evidence`
- `review_ready`
- `verified_open`
- `verified_with_waivers`
- `rejected`

### publish eligibility
- `blocked`
- `eligible_for_review`
- `eligible_for_publish`

---

## 规则引擎输出

每个版本都应该输出以下结果：

### 1. Scorecard
- code status
- data status
- weights status
- license status
- reproducibility status

### 2. Blockers
按类型分类：
- missing_required_evidence
- invalid_url
- unreachable_artifact
- checksum_missing
- license_ambiguity
- reproducibility_gap
- reviewer_rejection

### 3. Summary
- readiness label
- trust label
- public summary sentence
- internal reviewer summary

### 4. UI hints
- 最需要用户补的证据
- 最推荐下一步动作

---

## 产品交互要求

## 发布向导中
- 每一步显示通过 / 待补 / 阻塞状态
- 用户离开前知道哪些项还缺失
- 可直接跳到有问题的 section

## 审核工作台中
- reviewer 可逐项通过 / 驳回
- 可添加 blocker note
- 可标记 waiver
- 可看到自动校验结果与人工结论差异

## 公开详情页中
首屏必须清楚展示：
- 是否 verified open
- 哪些项是已验证
- 哪些项只是声明
- 哪些项仍有缺口

## 公开报告中
- 报告必须引用规则引擎输出
- 每个结论可追溯到 evidence item

---

## 数据结构建议

### EvidenceItem
建议字段：
- id
- resourceVersionId
- evidenceType
- label
- uri
- checksum
- metadataJson
- submittedById
- createdAt

### EvidenceCheckResult
建议字段：
- id
- evidenceItemId
- ruleKey
- resultStatus
- message
- machineGenerated
- checkedAt

### ReviewVerdict
建议字段：
- id
- resourceVersionId
- dimensionKey
- verdictStatus
- blockerType
- note
- actorId
- createdAt

### OpennessEvaluation
建议字段：
- id
- resourceVersionId
- overallStatus
- scoreJson
- blockerJson
- publicSummary
- internalSummary
- updatedAt

---

## 研发拆分建议

## Phase 1：规则定义
- 定义维度、状态、blocker 类型
- 建立 schema
- 建立基础 rule evaluation helper

## Phase 2：自动校验初版
- URL reachability
- checksum presence
- license completeness
- required fields completeness

## Phase 3：reviewer 介入
- 分项 verdict
- blocker note
- waiver
- 汇总结果计算

## Phase 4：产品接入
- submission wizard
- reviewer dashboard
- report generation
- public detail page summary card

---

## 验收标准

### 产品验收
- 平台可解释为什么某个资源不满足“完整开源”
- 发布者能看到明确 blocker
- 审核者能逐项结论化
- 用户能看到声明与验证的区别

### 技术验收
- 任一 resource version 都能生成 evaluation 输出
- 规则结果可缓存与重算
- UI 可读取结构化结果而不是拼文案

---

## 建议优先级

**优先级：P0 / 与目录数据库化并行推进**

这是平台最本质的价值兑现模块。
