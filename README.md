# Elpis

一个用于全栈知识学习与巩固的 **NestJS + Vue 3 全栈框架**，采用「框架 + 业务项目」分离设计。

- 本仓库是框架包 `@scccccccc/elpis`：负责 Nest 启动、配置合并、请求管道、Project / View 内置模块、业务模块扫描、静态资源兜底和 Vite 前端工程化；
- 业务项目（配套示例 `elpis-demo`）只维护自己的 `app/modules/`、`app/pages/`、`config/`、`model/`。

> 学习实践项目，尚未用于生产环境。

## Part2 成果

Koa 内核已全部移除，框架与 demo 都改为 Nest Module：

- `serverStart()` 由 `NestFactory.create()` 启动，默认监听 `8080`；`server.js` 仍是三行启动；
- 业务模块由 `ElpisModule.register()` 扫描 `process.cwd()/dist/modules/**/*.module.js`，框架源码不写业务类名；
- 内置 `ProjectModule` / `ViewModule` / `FallbackModule`，Fallback 永远最后注册，避免 `@Get('*')` 抢业务 GET；
- 全局管道：`ApiSignGuard`、`ValidationPipe`（HTTP 200 + `code:442`）、`ProjKeyInterceptor`（446）、`AuthTokenGuard`（401 / 页面 302 登录）；
- View 继续读 `.tpl`；静态资源在 `NestFactory.create` 之后用 `express.static` 挂载，兼容 `app/public` 与业务 `app/public`；
- 业务示例已迁移 Auth / User / Product；Koa loader、`elpis-core`、`app/controller|router|router-schema|service|middleware` 和 webpack 均已删除。

## 技术栈

| 分层 | 技术 |
| --- | --- |
| 服务端 | NestJS 12、Express 5、class-validator、knex、log4js |
| 前端 | Vue 3、Vue Router 4、Pinia、Element Plus |
| 构建 | Vite 6、@vitejs/plugin-vue、Less |
| 测试 | Mocha + supertest + assert |

## 顶层目录

| 路径 | 说明 |
| --- | --- |
| `app/main.ts` | Nest 启动入口：全局 Filter / Interceptor / Pipe、8080 监听 |
| `app/app.module.ts` | 根模块：`ConfigModule` + `ElpisModule.register()` + `ApiSignGuard` |
| `app/elpis.module.ts` | 框架模块聚合与业务模块扫描 |
| `app/common/` | BaseController、Guard、Filter、Interceptor、静态中间件、校验装饰器、fallback 兜底 |
| `app/config/` | `ConfigService`：框架默认 ← 业务默认 ← 环境配置 ← `serverStart` 参数 |
| `app/extend/` | Nest Provider：数据库、日志 |
| `app/modules/` | 框架内置模块：`project`、`view` |
| `app/pages/` | Vue 页面、Dashboard、widgets、前端入口与 `curl` |
| `app/public/` | 静态资源；`static/` 不打包，`dist/` 为 Vite 产物 |
| `app/view/` | Nunjucks 入口模板 |
| `app/vite/` | Vite dev / prod / 配置 / tpl 插件 |
| `app/types/express.d.ts` | `Request.projKey` 类型增强（不覆盖 express 原类型） |
| `config/` | 框架默认配置 |
| `model/` | 模型 / 项目加载器（业务配置放业务仓 `model/`） |
| `nest/` | 包出口 `@scccccccc/elpis/nest` |
| `validation/` | 包出口 `@scccccccc/elpis/validation` |
| `test/` | Project 接口回归（无同级 demo 时自动 skip） |
| `index.js` | 包入口：`serverStart` / `frontendBuild` |
| `dist/` | Nest 编译产物，`index.js` 只 require 这里 |

## 快速开始

### 环境

- Node.js >= 20.19；
- npm；
- `server.js` 入口会兜底 `_ENV`：脚本显式设置的 `_ENV` / `NODE_ENV` 优先，否则按 `local` 启动；Windows cmd 可直接执行 `npm run dev`，不再依赖 POSIX 的 `_ENV='local'` 前缀。

### 框架与 demo 的关系

```bash
# 框架仓库
npm install
npm run build

# 业务仓库（同级 elpis-demo）
npm run build:modules
```

`elpis-demo/node_modules/@scccccccc/elpis` 指向本仓库（npm link / file 依赖均可）。`server.js`：

```js
const { serverStart } = require('@scccccccc/elpis');

serverStart({
  name: 'elpis-demo',
  homePage: '/view/project-list',
});
```

### 双终端开发

```bash
# 终端 A：Vite dev server + HMR（9002），同时生成 dev tpl
npm run build:dev

# 终端 B：编译业务 Module，并启动 Nest（8080）
npm run dev
```

- `npm run build:modules`：`tsc -p tsconfig.json`，业务 TS 编译到 `dist/modules`；
- `npm run build:modules:watch`：监听编译；
- `npm run dev`：先编译，再并行跑 watch 与 nodemon；
- 页面：`http://localhost:8080/view/<entryName>`；
- Dashboard 通常带 `project_key`：`http://localhost:8080/view/dashboard?project_key=pdd`。

## 业务模块约定

业务源码：

```text
elpis-demo/app/modules/
├─ auth/
├─ user/
└─ product/
```

每个 `*.module.ts` 用 `@Module()` 声明，编译后在 `dist/modules` 下由框架扫描。框架源码不 import 任何具体业务模块。

```ts
@Module({
  controllers: [ProductController],
  providers: [ProductService],
})
export class ProductModule {}
```

## API 约定

- API 路径与 1.0 保持一致；
- 统一响应：成功 `{ success: true, data, metadata? }`；失败 `{ success: false, code, message }`，HTTP 仍为 200；
- 错误码：`442` 参数校验、`445` 签名、`446` 缺少项目标识、`401` 未登录、`50000` 服务端异常；
- `/api/*` 先过 `ApiSignGuard`；业务 API 缺 `project_key` 时 `ProjKeyInterceptor` 返回 446；未登录由 `AuthTokenGuard` 处理；
- 静态资源不走 `ServeStaticModule`，由 `main.ts` 在 `NestFactory.create()` 后调用 `ElpisModule.configureStatic(app)`。

## 测试

```bash
npm run build
npm test
```

测试会 chdir 到同级 `elpis-demo`，读取 demo 的 `model/`；找不到 demo 或 `dist` 时自动 skip。测试不会固定监听 8080。

## Part3

Part3 的 Agent / LLM 能力放在 `app/ai/`，继续按 Nest Module 组织；本 Part 不引入 Agent / LLM。

## License

ISC
