# Part3 plan · Agent Runtime Harness

> 技术方案。回答：分几层、怎么复用、怎么无状态、怎么接模型、页面放哪。
> 需求见 spec.md，顺序见 tasks.md。

## 1. 产物与目录

### 框架：`app/ai/` 十三层

    elpis/app/ai/
    ├── ai.module.ts          # @Global 装配：控制器 + 服务 + 注册表
    ├── index.ts              # 出口 barrel
    ├── llm/                  # LlmProvider 接口 + OpenAI 兼容实现
    ├── embedding/            # EmbeddingProvider 接口 + OpenAI 兼容实现
    ├── store/                # Store 接口（无默认实现）
    ├── skill/                # dist/skills 扫描 + 注册表 + 执行壳
    ├── tool/                 # dist/tools 扫描 + JSON Schema 校验
    ├── mcp/                  # stdio 客户端 + 工具适配
    ├── agent/                # dist/agents 扫描 + 纯声明校验
    ├── runtime/              # run 循环、SSE、控制器、错误码
    ├── rag/                  # chunk / ingest / retrieve / cite（纯函数）
    ├── memory/               # thread / checkpoint（只读写 Store）
    ├── guardrail/            # 四个挂点 + 规则执行
    ├── trace/                # TraceRecord 组装与回放
    └── eval/                 # runEval + 断言 + 报告

构建不用改：`nest-cli.json` 的 `sourceRoot` 是 `app`，`tsconfig.build.json` 的 `rootDir` 也是 `app`，`app/ai/**` 自动落到 `dist/ai/**`。

装配三条：

- `AiModule` 标 `@Global()`，在 `ElpisModule.register()` 的 `imports` 里排在业务模块扫描之前；业务 Module 能直接注入 `AiRegistry`，和现在注入 `ConfigService` / `LoggerProvider` 一样。
- 对外出口：`nest/index.js` + `nest/index.d.ts` 追加 `AiModule` / `AiRegistry`；新增 `@scccccccc/elpis/ai` 子路径（`ai/index.js` + `ai/index.d.ts`）给 demo 的脚本和自写 Provider 用，并提供 `createAiRuntime()` headless 装配入口，让 ingest / eval 脚本复用同一套 runtime。根 `index.js` 不动（C1）。
- `package.json` 的 `files` 补 `ai`（`dist` 已整目录发布），`exports` 补 `./ai`；不发源码。

### demo：能力产物与页面

    elpis-demo/
    ├── app/
    │   ├── skills/*.ts              → dist/skills/*.js
    │   ├── tools/*.ts               → dist/tools/*.js
    │   ├── agents/*.ts              → dist/agents/*.js
    │   ├── ai/
    │   │   ├── providers/*.ts       # 自写 LlmProvider
    │   │   ├── store/*.ts           # FileStore / DBStore
    │   │   └── orchestrator/*.ts    # LangChain / LangGraph 适配
    │   ├── modules/ai-registry/     # 把上面实现注册进 AiRegistry（会被 dist/modules 扫描）
    │   ├── pages/dashboard/agent/   # Agent 实验室
    │   ├── pages/dashboard/trace/   # Trace 回放
    │   ├── pages/dashboard/eval/    # Eval 报告
    │   └── pages/dashboard/router.js
    ├── fixtures/ai/                 # RAG 文档
    ├── fixtures/eval/               # 评测用例
    ├── scripts/ai-ingest.js
    ├── scripts/ai-eval.js
    └── config/config.default.js     # ai.*

**tsconfig 是本 Part 唯一必须动的 demo 编译配置**：现在 `rootDir: app/modules`、`outDir: dist/modules`，只编业务 Module；改成 `rootDir: app`、`outDir: dist`、`include: app/**/*.ts`（保留原来那条 `node_modules/@scccccccc/elpis/app/types/express.d.ts`）。这样 `app/modules/**` 仍出到 `dist/modules/**`（已有扫描路径不变），`app/skills/**` 等新目录自然出到 `dist/skills/**`。`build:modules` 脚本名与调用方式不变。

demo 的 `package.json` 只加两条 script（`ai:ingest` / `eval`）和 demo 侧依赖（LangChain / LangGraph 等）；框架不因演示加新依赖。

## 2. 分层与三种复用方式

| 层 | 职责 | 复用方式 | 谁实现 |
|----|------|----------|--------|
| `llm` | 模型调用、流式、工具调用协议 | 接口 + 换实现 | 框架接口与内置 OpenAI 兼容实现；demo 配置 / 自写 Provider |
| `embedding` | 文本向量化 | 接口 + 换实现 | 框架接口与内置实现；demo 配置 |
| `store` | trace / thread / memory / vector 持久化 | 接口 + 换实现 | 框架接口；demo 注入实现与路径 |
| `skill` | 业务能力单元 | 扫描注册 | demo |
| `tool` | 带 JSON Schema 的函数 | 扫描注册 | demo |
| `mcp` | 外部进程工具 | 纯框架客户端 + demo 声明 | 框架；demo 声明 server |
| `agent` | 纯声明：提示词 / 可用能力 / 模型 / 上限 | 扫描注册 | demo |
| `runtime` | 编排循环、SSE、控制器、错误码 | 纯框架逻辑 | 框架 |
| `rag` | 切分 / 灌库 / 召回 / 引用拼装 | 纯框架逻辑 + 接口 | 框架 |
| `memory` | thread 与 checkpoint | 纯框架逻辑 + Store | 框架 |
| `guardrail` | 输入输出拦截与脱敏 | 纯框架执行 + demo 规则 | 框架；demo 规则 |
| `trace` | run 记录与回放 | 纯框架逻辑 + Store | 框架 |
| `eval` | 用例执行、断言、报告 | 纯框架 runner + demo 用例 | 框架；demo 用例 |

三种复用方式不是三套框架，是三种扩展成本：**加能力不改框架、换实现不改调用方、业务逻辑不进框架。**

### 2.1 扫描注册（加能力不改框架）

- 扫描根：`process.cwd()/dist/{skills,tools,agents}`，递归、按路径排序，保证启动日志稳定。
- 导出约定：默认导出，或具名导出里的 `skill` / `tool` / `agent` 对象；对象必须含 `name`，`skill` / `tool` 必须含 `run`。
- 校验：名字 kebab-case 且全局唯一；tool 的 `parameters` 必须是 JSON Schema，用框架已有的 `ajv` 校验；agent 只认声明字段，扫描器发现 `run` 就报错并跳过（T4 的「纯声明」硬约束）。
- 失败不炸服务：打印 `[ai] skip dist/skills/xxx.js: <原因>`，服务照常启动；成功打印 `[ai] skill project-query`，T3 的启动日志就来自这里。
- 注册表一份：启动日志、`GET /api/ai/tool/list`、`GET /api/ai/agent/list` 同源；列表只回 `name` / `description` / `parameters` / `source`，不回函数体。
- 命名空间：`skill.<name>`、`tool.<name>`、`mcp.<server>.<tool>`、`agent.<name>`，模型侧不会撞名。
- 加一个 Skill = demo 写一个文件 + `build:modules`，框架零改动。

### 2.2 接口 + 换实现（换实现不改调用方）

| Port | 方法约定 | 内置默认 | demo 注入 |
|------|----------|----------|-----------|
| `LlmProvider` | `chat()` / `stream()` | `OpenAICompatibleProvider` | 自写协议实现 |
| `EmbeddingProvider` | `embed(texts)` | `OpenAICompatibleEmbedding` | 自写实现 |
| `Store` | `put()` / `get()` / `list()` / `delete()`，按命名空间隔离 | 无（不默认装配；测试替身放 `test/`） | `FileStore` / `DBStore` + 落盘路径 |
| `Orchestrator` | `run(ctx)` | `LoopOrchestrator` | LangChain / LangGraph 适配 |
| `Guardrail` | `check(stage, payload)` | `RuleGuardrail` | demo 规则或实现 |

- `AiRegistry` 是唯一注册入口：`useStore()`、`registerLlmProvider()`、`useOrchestrator()`、`addGuardrail()`、`setServices()`。注册在 demo 的 `app/modules/ai-registry` 的 `onModuleInit` 里做，这个 Module 会被现有 `dist/modules` 扫描。
- 调用方只依赖接口和注册表，不 import 具体实现；`ai.llm.default` 只是注册表里的一个键。
- 注册幂等；同名覆盖必须显式声明，否则启动失败，避免「以为换了实现，其实没换」。

### 2.3 纯框架逻辑（业务零知识）

- runtime 循环、SSE 编解码、心跳与取消。
- RAG 的切分、召回、引用拼装；memory 的上下文裁剪；trace 的记录与回放。
- 注册表校验、agent 声明校验、eval runner 与断言。
- 判据：把 demo 的 `dist/{skills,tools,agents}` 全删，框架仍能 `npm run build`、能启动、能返回「没有注册能力」；`app/ai` 里 grep 不到 demo 业务词。做不到就是业务漏进框架了。

## 3. 框架无状态

框架进程里只有注册表和 provider 对象；每个 run 的状态都从 Store 读、往 Store 写，跑完即弃。框架只定义 Store 接口，不内置持久化实现，也不拼存储路径。

| 状态 | Store 命名空间 | 写 | 读 | demo 注入 |
|------|----------------|----|----|-----------|
| Trace | `trace:<runId>` | run 结束（成功 / 拦截 / 失败 / 取消都写） | Trace 页、`GET /api/ai/trace/:runId` | Store 实现 + 路径 |
| 记忆 / Thread | `thread:<threadId>`、`memory:<threadId>:*` | 每轮追加消息、每个 checkpoint | 同一 `threadId` 的下一轮 | 同上 |
| 向量索引 | `vector:<collection>` | 灌库 / 重灌 | 检索 | 同上 |

- 框架不直接读文件系统、不拼存储路径；`ai.store.adapter` / `ai.store.path` 只被 demo 的注册代码消费，框架只拿到一个 `Store` 实例。
- 未注入 Store 时 Trace / 记忆 / RAG 持久化关闭，启动打印 `[ai] store not configured`，run 仍返回 steps（T2–T6 的过渡态）；demo 最迟在 T7 前注入 `FileStore`。测试用的 fake store 放 `test/`，不进运行时装配，也不作为验收依据。
- 重启验收（T10）：demo 用 `FileStore` 落 `ai.store.path`，进程重启后同一 `threadId` 仍能答「刚才问什么」；换 `DBStore` 才能多实例水平扩，接口不变。
- checkpoint 每个完成的轮次写一次，记录 `runId` / `threadId` / `round` / 消息快照；中断的 run 至少留下已产生的 `steps`。

## 4. 模型接入（不逐家写）

只内置一份 `OpenAICompatibleProvider`：`POST {baseURL}/chat/completions`，`stream: true` 时按 SSE 解析；embedding 走同一份配置的 `/embeddings`。用 Node 24 自带的 `fetch` 与 `ReadableStream`，不引新依赖，不用仓库里老版本 axios 的流式接口。

| 厂商 | baseURL 例 | model 例 | 备注 |
|------|------------|----------|------|
| OpenAI | `https://api.openai.com/v1` | `gpt-4o-mini` | 原生 |
| DeepSeek | `https://api.deepseek.com/v1` | `deepseek-chat` | 兼容协议 |
| 通义 | `https://dashscope.aliyuncs.com/compatible-mode/v1` | `qwen-plus` | 兼容模式 |
| Moonshot | `https://api.moonshot.cn/v1` | `moonshot-v1-8k` | 兼容协议 |
| 智谱 | `https://open.bigmodel.cn/api/paas/v4` | `glm-4-flash` | 兼容协议 |
| 本地 Ollama | `http://127.0.0.1:11434/v1` | `qwen2.5:7b` | 无 key |
| vLLM / SGLang | `http://127.0.0.1:8000/v1` | 部署名 | 自建 |

选型只写在 demo 的 `config.default.js`：

    ai: {
      llm: {
        default: 'deepseek',
        providers: {
          deepseek: { type: 'openai-compatible', baseURL: '...', apiKey: process.env.DEEPSEEK_API_KEY, model: 'deepseek-chat', supportsTools: true },
          local:    { type: 'openai-compatible', baseURL: 'http://127.0.0.1:11434/v1', model: 'qwen2.5:7b', supportsTools: false },
        },
      },
    }

- 换厂商 = 改 `ai.llm.default` 一行，调用方与 steps 形态都不变（T2）。
- 能力差异用配置表达：`supportsTools` / `maxTokens` / `temperature` / 额外 `headers`，不写 `if (vendor === ...)`。
- 模型不支持 function calling 时，框架退回受约束 JSON 协议：模型只输出 `{"action":"tool","name":"...","arguments":{}}` 或 `{"action":"final","output":"..."}`，解析器容忍代码围栏与前后空白，解析失败重试一次；steps 与原生工具调用同形。
- 框架没有的协议（Anthropic 原生、公司内部网关）：demo 在 `app/ai/providers/` 实现 `LlmProvider`（`id` + `chat` + `stream`），注册后把 `ai.llm.default` 指过去，框架不改。
- 密钥只从环境变量来：`config.default.js` 不写明文密钥，只写 `process.env.X` 引用；本地值进 `config.local.js`（已 gitignore），线上进部署环境变量。

## 5. 运行时与流式协议

    POST /api/ai/agent/run
      ApiSignGuard / AuthTokenGuard（两者都在 /api 上生效）→ Controller
        → Guardrail(input)
        → Store 读 thread
        → RAG retrieve（配置了才做）
        → 组装 messages
        → loop:
             LlmProvider.chat/stream
             有 tool_calls → 校验参数 → Guardrail(tool-args) → 执行 → Guardrail(result) → step
             无 tool_calls → final output
             到达 maxRounds / 取消 → 结束
        → Guardrail(output)
        → Store 写 trace + thread
      → data { runId, output, steps }

### SSE 事件

| 事件 | data | 时机 |
|------|------|------|
| `delta` | `{ text }` | 模型每吐一段文本 |
| `step` | 一个完整的 step 对象 | 每步结束时立即发，前端卡片不必等整轮 |
| `done` | `{ runId, output, steps }` | 终态，与 JSON 端点的 `data` 逐字段相同 |
| `error` | `{ success: false, code, message }` | 技术故障；已产生的 steps 仍写进 Trace |

### 传输细节

- 响应头：`Content-Type: text/event-stream`、`Cache-Control: no-cache`、`Connection: keep-alive`、`X-Accel-Buffering: no`；`flushHeaders()` 后开始写。
- 心跳：默认 15s 一条注释帧，防代理掐连接。
- 取消：监听 `req.close`，abort provider 请求与工具执行，Trace 标 `cancelled`。
- 浏览器端不能用 `EventSource`：它只能 GET、不能带 `s_t` / `s_sign`。用 `fetch` + `ReadableStream` 手动解析 `event:` / `data:`，签名算法复用 `app/pages/common/curl.js`，cookie 走 `credentials: 'include'`。
- 所有 curl 验证同样要带 `s_t` / `s_sign` 与登录 cookie；AI 端点不提供免签调试通道，也不给自己开白名单（C4）。
- 默认上限（框架 `config.default.js` 的 `ai.runtime`，demo 可覆盖）：`maxRounds=6`、`maxToolCalls=12`、`maxDepth=3`、`llmTimeoutMs=60000`、`toolTimeoutMs=10000`、`sseHeartbeatMs=15000`。

### 错误与拦截分流

| code | 场景 | 响应 |
|------|------|------|
| 401 | 未登录 | 现有信封，demo Guard 抛 |
| 445 | 验签失败 | 现有信封，框架 Guard 抛 |
| 51001 | 模型调用失败 / 超时 | `success: false` + code |
| 51002 | 轮次、工具数、委派深度超限 | `success: false` + code |
| 51003 | agent 选择失败（未注册 / 多个候选无默认 / 空注册表调 agent/run） | `success: false` + code |
| 51004 | Store 未注入，Trace / 记忆 / RAG 读接口不可用 | `success: false` + code |

Guardrail 拦截不算技术故障：返回 `success: true`，`output` 是拒答文案，`steps` 里有一条 `guardrail` 步，Chat 与 Trace 都能看见。流式时拦截走 `done`，不走 `error`；`error` 只承载技术故障。

## 6. 能力模块

### 6.1 Skill / Tool / Agent

- Skill 是业务动作（如 `project-query`），Tool 是通用函数 + JSON Schema；两者都注册成模型可调的 function，agent 声明里按名引用。
- Skill / Tool 的 `run(input, ctx)` 不直接依赖 Nest 容器：`ctx` 提供 `store` / `logger` 与 demo 注入的 `services`（DB、ProjectService 等），由 `ai-registry` 模块 `registry.setServices()` 提供。扫描文件因此可单测，也不自己 new 连接。
- Agent 声明字段：`name` / `description` / `llm`（可选：provider 注册键，留空跟随 `ai.llm.default`）/ `systemPrompt` / `skills[]` / `tools[]` / `agents[]` / `maxRounds` / `orchestrator`。**没有 `run`**，runtime 负责执行。demo 的默认 agent 不写死 `llm`，T2 改一行默认厂商才对 agent 也生效。
- 选择顺序：请求里的 `agent` → `ai.agent.default` → 唯一注册的 agent；注册表为空时 `/api/ai/chat` 走内置最小对话（纯 LLM、无工具），`/api/ai/agent/run` 则报 51003；多个 agent 且没配 default 是歧义，直接 51003。T2 因此不依赖 Skill / Agent 先落地。
- 装配 prompt 时只放被引用能力的描述与参数 Schema，不把全部注册表塞进去。
- 「查项目」由 demo 的 Skill 实现并查 demo 的库；框架只负责把它暴露给模型。

### 6.2 RAG

- 切分：`ai.rag.chunk = { size, overlap }`（默认 600 / 80），纯框架逻辑：先按段落 / 句子边界切，超长再硬切；改一行重灌，检索粒度跟着变（T9）。
- 灌库：demo `npm run ai:ingest` → 读 `ai.rag.source` → `chunk()` → `embed()` → 写 `vector`；按 `docId + chunkIndex + hash` 幂等，重灌先清 collection。
- 检索：`topK`（默认 4）+ 相似度阈值；命中片段作为一个 `retrieval` step，带 `source` / `chunkIndex` / `score` / 片段预览。
- 引用：回答末尾按命中顺序拼 `[1] 来源#段号`；没命中就明说「资料里没有」，不许编。
- 向量计算用余弦，可放内存算，但读写必须经过 `Store`，不许绕过。

### 6.3 Thread / Checkpoint

- `threadId` 由 demo 前端生成（`crypto.randomUUID()`）并随请求带上；服务端也接受缺省时新建，并写进 Trace 供回查。
- 每轮把 user / assistant 消息与工具调用摘要写 `thread:<threadId>`；按 `ai.memory.maxMessages`（默认 20）裁剪，老消息压成摘要，别把整段 RAG 原文反复塞回 prompt。
- checkpoint 每轮一份；T10 只要求「重启后同一 threadId 还能答刚才问什么」，不要求补完中断的 run。
- 不落进程内存：框架重启、换实例都从 Store 恢复。

### 6.4 Guardrail

- 四个挂点：input（进模型前）、tool-args（执行前）、tool-result（回模型前）、output（回用户前）。
- 规则在 demo：`ai.guardrail.rules` 或 demo 注册的 `Guardrail` 实现；动作 `block` / `redact` / `log`。
- 输入拦截 fail-closed：不进模型、不调工具，直接返回拒答；tool-args 拦截按工具失败处理并记 step；输出脱敏后再返回与落 Trace。
- Trace 只记规则 id、挂点、动作、命中位置，不复制敏感原文。

### 6.5 Trace

- 记录字段：`runId` / `threadId` / `parentRunId` / `agent` / `input` / `output` / `steps` / `model` / `usage` / `status` / `error` / `guardrail` / `startedAt` / `endedAt`。
- 状态：`succeeded` / `blocked` / `failed` / `cancelled`，四种都写。
- `GET /api/ai/trace/:runId` 只读；仍走登录 + 验签，不进白名单。
- 脱敏：`apiKey`、`authorization`、cookie 不落 Trace；超长输入输出截断并标 `truncated`。
- 子 agent 的 run 用 `parentRunId` 串起来，Trace 页可按链路展开。

### 6.6 Eval

- 框架出 `runEval({ cases, target, reportPath, model })`；demo 的 `scripts/ai-eval.js` 调它，`npm run eval` 一条命令跑完。
- 脚本不复制编排：target 来自 `createAiRuntime()` 或在本地起服务走 HTTP，都与线上同一套 runtime；ingest 脚本同样用 headless 入口拿 embedding 与 Store。
- 用例：`id` / `input` / `threadId?` / `expect`。断言支持 `contains` / `notContains` / `regex` / `stepType` / `guardrailBlocked` / `citations`。
- 报告：`{ startedAt, provider, model, total, passed, failed, cases: [{ id, input, pass, reasons, runId }] }`，写 demo 的 `ai.eval.report` 路径；JSON 为真源，Markdown 只是摘要。
- 页面上看的必须是同一份文件：demo 自己的业务模块提供只读接口（如 `GET /api/demo/ai-eval/report`，走登录），框架不提供 `/api/ai/eval`（T11）。
- 可复现：`temperature=0`、固定 fixture、报告里钉 provider / model / chunk 配置，换模型后旧结论不算数。

### 6.7 MCP

- demo config 声明：`ai.mcp.servers = [{ name, command, args, env, cwd }]`；框架不猜命令，只执行显式声明。
- 框架客户端：stdio 起子进程，JSON-RPC 2.0 完成 `initialize` → `notifications/initialized` → `tools/list` → `tools/call`；工具名 `mcp.<server>.<tool>`。
- 懒启动 + 超时：第一次用才拉起；单次调用超时 kill 并记失败 step；stderr 进日志但不进模型上下文。
- 降级：server 起不来只告警，不影响启动、不影响内置 Skill；工具列表里标不可用。
- 形状统一：MCP 工具与内置 Skill 产出的 step 字段一致，前端不为 MCP 写第二套卡片（T8）。
- 生命周期：app 关闭统一 kill 子进程，防僵尸进程。

### 6.8 LangChain / LangGraph

- 编排可插拔：`Orchestrator` 接口只有一个 `run(ctx)`；默认 `LoopOrchestrator` 是纯框架逻辑。
- demo 在 `app/ai/orchestrator/` 写适配，注册后由 `ai.orchestrator.default` 或 agent 的 `orchestrator` 字段选中；依赖装 demo，框架不新增 langchain 依赖。
- 适配器只实现 `Orchestrator` 接口，不新增 `runAgent()` 入口；执行仍由框架 runtime 调起，guardrail、trace、SSE 由 runtime 统一包住，适配器只通过 ctx 发 step / 调工具。
- 事件映射：把 chain 回调 / graph 节点开始结束映射成 step，保留 `type` / `name` / `round` / `status`，只追加 `planner: 'langchain'` 或 `node: 'plan' | 'execute' | 'observe'`。
- 前端零改动：Chat / Trace 只按 `step.type` 渲染，附加字段照常展示（T12）。

### 6.9 Multi-Agent

- Agent 声明 `agents: []` 即允许委派；框架把子 agent 暴露成内部工具 `agent.<name>`，模型调用即委派。
- 父 run 的 `steps` 里出现 `type: 'agent'` 的步，带 `from` / `to` / `task` / `childRunId`；子 run 的步骤以 `agent` 字段打平进父 steps（可截断），Chat 就能看见跨 agent 协同（T13）。
- 子 run 独立 Trace，`parentRunId` 关联；委派深度受 `ai.runtime.maxDepth` 限制，环路检测命中直接 51002。
- 框架不写业务分工：谁做规划、谁做检索、谁写总结，全在 demo 的 agent 声明里。

## 7. 前端落位（全部在 elpis-demo）

| 页面 | dashboard 路由 | 落点 |
|------|----------------|------|
| Agent 实验室 | `/view/dashboard/agent` | `app/pages/dashboard/agent/` |
| Trace 回放 | `/view/dashboard/trace` | `app/pages/dashboard/trace/` |
| Eval 报告 | `/view/dashboard/eval` | `app/pages/dashboard/eval/` |

三步接线，全部走已有扩展位：

1. **菜单**：demo `model/business/project/<project>.js` 的 `menu` 里加 `moduleType: 'custom'` + `customConfig: { path: '/agent' }`；`dashboard.vue` 已有的 `pathMap.custom` 会拼成 `/view/dashboard/agent`。
2. **路由**：demo `app/pages/dashboard/router.js` 里向 `routes` / `siderRoutes` push 三个子路由；`module-view.vue` 对 `custom` 已有 `router-view`，框架页面一个字符不改。
3. **组件**：`agent-chat`（逐字渲染 + 输入 + threadId 保持）、`tool-call-card`（按 `step.type` 渲染，未知 type 走兜底）、`trace-view`、`eval-view`；全部放 demo，不放框架的 `app/pages`。

其它硬约束：

- 不新建 `entry.*.js`、不新建 `.tpl`、不新建 `index.html`；页面是 dashboard 的子路由，`frontendBuild()` 与现有入口扫描不动。
- SSE 客户端用 `fetch` + `ReadableStream`，签名复用 `curl.js` 的算法，不再抄第三份密钥。
- Trace 页支持 `?runId=` 参数，Chat 复制 runId 后直接打开回放（T7）。
- eval 页读 demo 自己的报告接口，同一份 JSON，不在浏览器里重算。
- 验收时 `git diff --name-only` 里框架前端目录为空，才算「框架零改动」。

## 8. 配置清单

| 配置 | 定义方 | 用途 | 入库 |
|------|--------|------|------|
| `ai.runtime.*` | 框架 `config/config.default.js` | 轮次 / 超时 / 心跳 / 深度缺省 | 是（无密钥） |
| `ai.llm.default` | demo `config.default.js` | 当前 provider 键，一行换厂商 | 是 |
| `ai.llm.providers.*` | demo `config.default.js` | baseURL / model / 能力开关；`apiKey` 读 env | 结构入库，密钥不入库 |
| `ai.embedding.*` | demo | embedding provider 与模型 | 是 |
| `ai.store.*` | demo | Store 实现与落盘路径，只被 demo 注册代码消费 | 路径入库，实现看 demo |
| `ai.rag.chunk` / `topK` / `source` / `collection` | demo | 切分粒度、召回数、文档目录 | 是 |
| `ai.memory.maxMessages` | demo | 上下文裁剪 | 是 |
| `ai.mcp.servers` | demo | 外部进程声明 | 是 |
| `ai.guardrail.rules` | demo | 拦截 / 脱敏规则 | 是 |
| `ai.agent.default` | demo | 缺省 agent 名；不配时按「唯一注册」兜底 | 是 |
| `ai.eval.report` / `cases` | demo | 报告路径与用例目录 | 是 |
| `ai.orchestrator.default` | demo | `loop` / `langchain` / `langgraph` | 是 |

## 9. 接线：改哪 / 不改哪

| 改（实现期） | 不改 |
|--------------|------|
| 框架新增 `app/ai/**` 十三层 | `serverStart()` / `frontendBuild()` 签名、根 `index.js` |
| `app/elpis.module.ts` 挂 `AiModule` | 业务模块扫描顺序与 `dist/modules` 契约 |
| `nest/index.*` 与新增 `ai/index.*` 出口 | 现有 API 路径、信封、442 / 445 / 446 / 401 |
| 框架 `config.default.js` 加无密钥的 `ai.runtime` 缺省 | demo 的鉴权、View、静态兜底 |
| 框架 `package.json` 的 `files` / `exports` 补 `ai` | Vite 入口扫描与 `.tpl` 插件 |
| demo `tsconfig` 的 `rootDir` / `outDir` / `include` | demo `server.js`、`build:modules` 脚本名 |
| demo 新增 `app/{skills,tools,agents,ai}`、`fixtures`、`scripts` | 现有 auth / article / user / product 模块 |
| demo 菜单、路由、三个页面 | 框架 `moduleType` 枚举与 `dashboard.vue` |

## 10. 风险与对策

| 风险 | 对策 |
|------|------|
| SSE 被反向代理缓冲，前端像卡住 | `X-Accel-Buffering: no` + 15s 心跳；部署文档写明关 Nginx `proxy_buffering` |
| 模型不支持 function calling | 受约束 JSON 协议 + 容错解析 + 一次重试，steps 形态不变 |
| 流式中断丢步骤 | 每个 step 完成即发并即时写 Trace；`done` 兜底整包，断流按 runId 补齐 |
| 文件 Store 多进程互相覆盖 | 验收用单进程；上线换 DB Store，接口不变 |
| MCP 子进程泄漏 / 卡死 | 统一 shutdown kill、单次调用超时 kill、懒启动 |
| Trace 存敏感信息 | 只记规则与片段预览，apiKey / cookie / authorization 一律脱敏 |
| Eval 结论不可复现 | `temperature=0`、固定 fixture、报告钉 provider / model / chunk 配置 |
| token 成本失控 | maxRounds / maxToolCalls / maxMessages / 输出截断，usage 进 Trace |
| 鉴权被顺手绕开 | 验收明确查白名单与 `@Public()`；401 / 445 必须各有一条证据 |
