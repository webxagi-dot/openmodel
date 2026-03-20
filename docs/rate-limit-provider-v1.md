# Open Model Hub Rate Limit Provider v1（2026-03-13）

## 目标

把当前限流能力从“业务代码直接依赖进程内 `Map`”升级为“业务代码只依赖 provider interface”。

这样后续接 Redis / Upstash REST / 其他共享后端时，不需要重写 API 路由本身。

---

## 当前实现

当前实现位于：

- `lib/rate-limit.ts`

当前 provider：

- `memory`

当前接口：

- `enforceRateLimit(input)`
- `createRateLimitHeaders(result)`
- `buildRateLimitKey(input)`
- `getRateLimitProviderDescriptor()`

其中：

- 路由代码只调用 `enforceRateLimit`
- provider 负责实际计数与窗口行为
- headers 仍由统一 helper 输出

---

## 当前模式

### `memory`
- 基于进程内 `Map`
- 适合 local / 单机 demo
- 不适合多实例 production

环境变量：

- `OMH_RATE_LIMIT_PROVIDER=memory`

如果未设置，当前默认仍落到 `memory`。

---

## 为什么先做接口，不立刻接共享后端

当前 P0 阶段更重要的是先把边界固定住：

- 业务路由不再直接依赖 `Map`
- provider 选择可以走环境变量
- production mode 可以对 process-local provider 给出警告

这能避免后续接共享后端时大面积回改认证、提交、讨论、artifact 上传等路由。

---

## 下一步兼容路线

后续推荐优先补一个共享 provider，例如：

- Redis provider
- Upstash REST provider

接入后目标是：

- `OMH_RATE_LIMIT_PROVIDER` 支持共享后端实现
- local 继续保留 `memory`
- production 默认不再接受 process-local provider

---

## 当前已知限制

当前 `memory` provider 仍然有这些限制：

- 多实例之间不共享计数
- 重启会丢失窗口状态
- 不能代表 deploy-wide 实际限流效果

因此这次改动的价值在于：

> 先把接口边界做对，再把共享能力换进去。
