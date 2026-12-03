# Part3 spec · Agent Runtime Harness

> 需求分析。先走完 spec → plan → tasks，再贴实现 Prompt（开头钉三件套）。本文件在 **elpis** 仓库。
> 本 Part 只加运行时与合同，不换 Nest / Vite 内核；写代码从 tasks.md 的 T1 才开始。

## 目标

在已有 Vite + Nest 之上，给 elpis 加一层**可上线的 Agent Runtime Harness**：

- 框架出运行时、协议、注册表与能力接口；
- 业务仓 elpis-demo 出模型配置、Skill / Tool / Agent 声明、数据、页面与密钥；
- 换一个业务只改 demo，不改框架；`app/ai` 里出现业务名词即视为越界。

「可上线」不是能跑 demo：鉴权、密钥、超时、取消、错误码、Trace、Eval、无状态，缺一项都不算。演示可以简单，合同不能是演示专用。

## 稳定面（合同）

| # | 合同 | 口径 |
|---|------|------|
| C1 | `serverStart()` / `frontendBuild()` 签名不变 | 根 `index.js` 的导出与参数不动；demo `server.js` 仍只调 `serverStart()` 启动；8080 监听不变 |
| C2 | `POST /api/ai/agent/run` 的响应 `data` 恒为 `{ runId, output, steps }` | 信封沿用 Part2 的 `{ success, data }`；`data` 三个字段名锁死：大小写、单复数、层级都不动，只能在 `steps` 元素里加字段 |
| C3 | 流式端点的 `done` 事件与 JSON 端点同构 | `done` 的 data 与该端点 JSON 的 `data` 逐字段相同，前端一套 reducer 消费两种传输 |
| C4 | `/api/ai/*` 走登录 + 验签，不进白名单 | 不加 `apiSignVerify.whiteList`、不加 `@Public()`；未登录 401，验签失败 445，与现有 API 一致，SSE 也不例外 |
| C5 | 前端全部在 elpis-demo | 页面走已有 `moduleType: 'custom'` + `customConfig.path` 扩展位；框架不新增 moduleType，不改 dashboard 路由机制，不新增 `entry.*` / `.tpl` / `index.html` |
| C6 | Part1 / Part2 合同继续有效 | 200 + `{ success, data }` 信封、View 渲染、静态兜底、`dist/modules` 业务扫描、`build:modules` 构建路径都不变 |

### C2 补充：run / step 语义

- `runId`：一次 run 的唯一标识，Trace 按它回放，不按 thread 回放。
- `output`：最终给用户看的文本；过程与中间产物只放 `steps`。
- `steps`：按发生顺序的数组；每个元素至少含 `type` / `name` / `round` / `status`，其余字段按 type 扩展。新增 type 前端走兜底卡片，不许为某个业务名写死渲染分支。
- 拦截不换形态：Guardrail 拦截仍返回三字段（`output` 为拒答文案，`steps` 含 `guardrail` 步）；鉴权失败仍按 401 / 445；其余技术故障才走 `success: false` + `code`（51xxx）。
- `threadId` 不属于响应合同：由前端生成或从 Trace 记录回查，缺省时服务端创建并写进 Trace，不塞进 `data`。

### C3 补充：流式事件

- 固定四类事件：`delta`（增量文本）/ `step`（一条步骤）/ `done`（终态整包）/ `error`（终态错误）。
- `done` 只发一次，发完关连接；`steps` 必须完整，断流后可按 `runId` 从 Trace 补齐。
- `error` 的 data 与 JSON 失败信封同形：`{ success: false, code, message }`。

## 能力面（本 Part 交付）

| 端点 | 用途 | 响应 |
|------|------|------|
| `POST /api/ai/chat` | 对话入口，默认 agent 的薄封装 | `data: { runId, output, steps }` |
| `POST /api/ai/chat/stream` | 同上，SSE | `delta` / `step` / `done` / `error` |
| `POST /api/ai/agent/run` | 指定 agent 跑一轮（合同端点） | `data: { runId, output, steps }` |
| `POST /api/ai/agent/run/stream` | 同上，SSE | `delta` / `step` / `done` / `error` |
| `GET /api/ai/tool/list` | 工具注册表 | `data: ToolMeta[]` |
| `GET /api/ai/agent/list` | Agent 声明注册表 | `data: AgentMeta[]` |
| `GET /api/ai/trace/:runId` | Trace 回放 | `data: TraceRecord` |

执行类端点（chat / agent/run 及其 stream）的请求体统一为 `{ input: string, threadId?: string, agent?: string }`；`input` 必填。`agent` 选择顺序：请求参数 → `ai.agent.default` → 唯一注册的 agent；有多个 agent 且没配 default 属于歧义，直接 51003，不猜。

`/api/ai/chat` 在注册表为空时不要求 agent：走内置最小对话（纯 LLM、无工具），保证 T2 在 Skill / Agent 落地前就能验通；`/api/ai/agent/run` 在注册表为空时报 51003。请求显式指定了不存在的 agent，两个端点都报 51003；多个候选且没配 default 同样按选择失败处理。

`/api/ai/chat` 与 `/api/ai/agent/run` 共用同一个 runtime，chat 只是少一层 agent 选择，**不许出现第二套执行链路**。

评测报告不走 `/api/ai/eval`：`npm run eval` 落盘报告，eval 页读同一份文件；读取接口若需要，由 demo 自己的业务模块提供，不占框架的 `/api/ai` 命名空间。

## 责任边界

| 框架负责 | demo 负责 |
|---|---|
| runtime 循环、SSE 协议、注册表扫描与校验 | Skill / Tool / Agent 的声明与实现（含「查项目」） |
| `LlmProvider` / `EmbeddingProvider` / `Store` / `Orchestrator` 接口 | 模型选型与密钥；框架没有的协议由 demo 实现 `LlmProvider` 注册 |
| RAG 的切分、召回、引用拼装（纯逻辑） | 文档 fixture、灌库脚本、`ai.rag.chunk` 取值 |
| Trace / 记忆 / 向量索引的读写协议（框架不内置持久化实现） | `Store` 实现与落盘路径（demo 注入） |
| Guardrail / Eval 的执行骨架 | 规则内容、评测用例与阈值、报告页 |
| MCP 客户端与进程管理 | MCP server 声明（demo config）与外部进程 |
| 无业务名 / 无业务表 / 无业务页面 | 页面、菜单、路由、组件、文案 |

一句话：**框架只认接口和目录约定，demo 只写实现和声明。**

## 术语

| 术语 | 含义 |
|------|------|
| Skill | demo 的业务能力单元（如 project-query），扫描注册，可被模型调用 |
| Tool | 带 JSON Schema 的函数，扫描注册，模型按参数调用 |
| Agent | 纯声明：提示词、可用 skill / tool / agent、模型与轮次上限；**没有执行代码** |
| Run | 一次从输入到 output 的执行，唯一 `runId`，产出 `steps` |
| Step | `steps` 的一个元素，公共字段 `type` / `name` / `round` / `status`，按发生顺序 |
| Thread | 多轮上下文容器，`threadId` 关联，内容在 Store |
| Trace | run 的完整记录，可按 `runId` 回放 |
| Guardrail | 输入 / 工具参数 / 工具结果 / 输出四个挂点的拦截与脱敏 |
| RAG | 切分 → 向量化 → 检索 → 引用，检索命中进 `steps` |
| MCP | 外部进程工具协议，工具与内置 Skill 同形态出现在 `steps` |
| Eval | 用例集 + 断言 + 报告，离线可复现 |

## 禁止

- demo 里自写 `runAgent()` 一类编排函数，绕过框架 runtime
- 把「查项目」这类业务写进框架（Skill / Tool / 提示词 / 表名都不行）
- 为 Chat 另起 `index.html` 或独立前端工程（必须复用 dashboard 入口）
- 改 `runId` / `output` / `steps` 字段名（含大小写、单复数、嵌套层级）
- 为演示关掉鉴权（加白名单、加 `@Public()`、跳过验签都算）

## 非目标

- 不做计费、配额、多租户隔离
- 不做可视化工作流画布（LangChain / LangGraph 用代码适配，不做编辑器）
- 不在框架里逐家接模型 SDK，不内置任何厂商密钥
- 不替换 Nest / Vite 内核，不改 Part1 / Part2 的构建与渲染路径

## 验收（Part 结束）

- T1–T14 每条完成标准都有证据：命令输出、启动日志、页面截图或 Trace 记录
- 合同矩阵逐条过：run 三字段、`done` 同构、`/api/ai/*` 的 401 与 445、无新 moduleType
- 安全：demo 代码里没有为 `/api/ai/*` 加白名单或 `@Public()`，密钥只从环境变量来
- 无状态：重启服务后同 `threadId` 能接着聊；Trace / 记忆 / 向量索引都在 demo 注入的 Store
- 页面：dashboard 的 Agent 实验室、Trace、Eval 三个 custom 页面可用，前端构建产物不新增 entry / `.tpl`
- 框架自查：`app/ai` 内 grep 不到 demo 业务名；demo 内 grep 不到自写编排函数
- 复盘：walkthrough 覆盖流式、MCP、RAG、记忆、Guardrail、Trace、Eval、多 Agent
