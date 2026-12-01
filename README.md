# Elpis

一个用于全栈知识学习与巩固的 **Koa + Vue 3 全栈框架**。

项目采用「框架 + 业务项目」的分离设计：

- 本仓库是框架包 `@scccccccc/elpis`，负责约定式服务端加载、Vite 工程化、Dashboard 渲染内核；
- 业务项目（配套示例为 `elpis-demo`）只关心自己的 `controller` / `service` / `router` / `model` / `pages`。

> 这是一个学习实践项目，适合用来理解 BFF 分层、配置驱动页面和中后台搭建，尚未用于生产环境。

## 目录

- [特性](#特性)
- [技术栈](#技术栈)
- [目录结构](#目录结构)
- [快速开始](#快速开始)
- [整体架构](#整体架构)
- [后端开发](#后端开发)
- [前端开发](#前端开发)
- [Dashboard 配置](#dashboard-配置)
- [业务扩展](#业务扩展)
- [Part1 收尾](#part1-收尾)
- [开发规范](#开发规范)
- [注意事项](#注意事项)

## 特性

- **约定式加载**：controller、service、router、router-schema、middleware、extend、config 按目录自动注册，文件名即模块名。
- **Koa BFF 分层**：接入层（路由 / 签名 / 参数校验）→ 业务层（controller / config / extend）→ 输出层（service）。
- **前后端一体**：Koa 负责服务端模板渲染和首屏变量注入，Vue 3 接管页面交互。
- **Vite 工程化**：多入口、HMR、Vue SFC、Less、代码分割、生产压缩。
- **Dashboard 配置驱动**：用 JSON Schema + UI Option 描述表格、搜索、表单、详情，少量代码搭出 CRUD 中后台。
- **模型 / 项目继承**：`model` 提供基础配置，`project` 按 key 深度覆盖，支持多项目复用同一套页面。
- **业务扩展钩子**：业务方可覆盖 Dashboard 路由、动态组件、表单控件、搜索控件。
- **开发期辅助**：API 签名校验、JSON Schema 参数校验、统一异常处理、log4js 日志落盘。

## 技术栈

| 分层 | 技术 |
| --- | --- |
| 服务端 | Node.js、Koa 2、koa-router、koa-nunjucks-2、koa-bodyparser、koa-static |
| 校验 / 工具 | Ajv（draft-07）、md5、lodash、log4js |
| 前端 | Vue 3、Vue Router 4（history 模式）、Pinia、Element Plus |
| 构建 | Vite 6、@vitejs/plugin-vue、Less |
| 测试 | Mocha + supertest + assert |

## 目录结构

```text
elpis/
├─ app/
│  ├─ controller/              # 控制器，约定式加载
│  ├─ service/                 # 服务层，约定式加载
│  ├─ router/                  # 接口路由
│  ├─ router-schema/           # API 参数校验 schema（Ajv）
│  ├─ middleware/              # 自定义中间件
│  ├─ extend/                  # app 扩展（如 logger）
│  ├─ middleware.js            # 全局中间件注册入口
│  ├─ pages/                   # Vue 页面与前端入口
│  │  ├─ boot.js               # Vue 应用启动器
│  │  ├─ dashboard/            # Dashboard 框架页面
│  │  ├─ widget/               # 通用小部件
│  │  ├─ store/                # Pinia store
│  │  └─ common/               # 前端工具（curl 等）
│  ├─ view/entry.tpl           # 页面模板（Nunjucks）
│  ├─ public/                  # 静态资源与构建产物
│  │  ├─ static/               # 不参与打包的静态文件
│  │  └─ dist/                 # Vite 产物、入口 tpl
│  └─ vite/                    # Vite 配置、dev/prod 入口、tpl 插件
├─ config/                     # 多环境配置（default / local / beta / prod）
├─ elpis-core/                 # 框架内核：loader 与启动流程
├─ model/                      # 模型 / 项目加载器（业务配置放在业务项目）
├─ test/                       # 接口测试
└─ index.js                    # 包入口：serverStart / frontendBuild
```

## 快速开始

### 环境要求

- Node.js >= 20.19；
- npm；
- 示例脚本使用 Windows 的 `set "NODE_ENV=..."` 写法，macOS / Linux 请改成 `NODE_ENV=...`。

### 在业务项目中接入

业务项目与框架仓库可以是同级目录，通过 `npm link` 或 `file:` 依赖引用：

```bash
# 框架仓库
npm link

# 业务项目
npm link @scccccccc/elpis
```

link 后可以用 `npm ls @scccccccc/elpis` 确认指向本地框架仓库。Vite 的 root 仍是业务项目 cwd；框架自己的页面通过 `/@fs/` 访问，`server.fs.allow` 已同时放行业务 cwd 和 elpis 包根。

也可以在业务项目的 `package.json` 中直接声明：

```json
{
  "dependencies": {
    "@scccccccc/elpis": "file:../elpis"
  }
}
```

业务项目的最小结构：

```text
my-project/
├─ app/
│  ├─ controller/
│  ├─ service/
│  ├─ router/
│  ├─ router-schema/
│  ├─ pages/
│  │  └─ project-list/entry.project-list.js
│  └─ middleware.js             # 可选，业务全局中间件
├─ config/
├─ model/
├─ build.js
├─ server.js
└─ package.json
```

`server.js` 负责启动 Koa 服务：

```js
const { serverStart } = require('@scccccccc/elpis');

serverStart({
    name: 'my-project',
    homePage: '/view/project-list',
});
```

`build.js` 负责构建前端：

```js
const { frontendBuild } = require('@scccccccc/elpis');

frontendBuild(process.env.NODE_ENV);
```

业务项目的 `package.json` 脚本示例：

```json
{
  "scripts": {
    "dev": "set \"NODE_ENV=local\" && nodemon ./server.js",
    "beta": "set \"NODE_ENV=beta\" && node ./server.js",
    "prod": "set \"NODE_ENV=production\" && node ./server.js",
    "build:dev": "set \"NODE_ENV=local\" && node --max_old_space_size=4096 ./build.js",
    "build:prod": "set \"NODE_ENV=production\" && node ./build.js"
  }
}
```

> `dev` 脚本依赖 `nodemon`，业务项目需要自行安装。

### 本地启动

以下命令均在业务项目根目录执行。Vite 开发是双进程：终端 1 负责 Vite dev server，终端 2 负责 Koa 页面服务：

```bash
# 终端 1：Vite dev server + HMR，同时生成 dev tpl
npm run build:dev

# 终端 2：启动 Koa 服务
npm run dev
```

默认地址：

- Koa 服务：`http://localhost:3343`
- Vite dev server：`http://127.0.0.1:9002`

Part1 验收使用 `8080` 读取页面时，在终端 2 设置端口：

```powershell
set "PORT=8080" && npm run dev
```

页面访问规则：

```text
/view/<entryName>
```

例如 `app/pages/project-list/entry.project-list.js` 对应：

```text
http://localhost:3343/view/project-list
```

Dashboard 页面通常还需要 `project_key`：

```text
http://localhost:3343/view/dashboard?project_key=pdd
```

### 构建

`frontendBuild(env)` 目前支持两种环境：

| env | 行为 | 产物 |
| --- | --- | --- |
| `local` | 启动 Vite dev server，开启 HMR，dev 产物走内存 | 无落盘 bundle；入口 tpl 写入 `app/public/dist` |
| `production` | Vite 生产构建，JS / CSS 分目录并压缩 | `app/public/dist/prod`，入口 tpl 写入 `app/public/dist` |

> 框架仓库的定位是可被业务项目引用的包，通常不在本仓库内直接启动服务；Koa 服务由业务项目的 `serverStart()` 启动。本仓库可单独执行 `npm test`、`npm run lint`，前端联调在业务项目里执行 `npm run build:dev`。

## 整体架构

### 请求链路

```text
HTTP 请求
  │
  ├─ /view/:page        页面请求
  │    └─ ViewController.render
  │         └─ Nunjucks 渲染 dist/entry.<page>.tpl
  │              └─ 浏览器加载 Vite 产物
  │                   └─ Vue 挂载 #app
  │
  └─ /api/...           API 请求
       └─ 中间件链
            └─ koa-router
                 └─ Controller
                      └─ Service
                           └─ model / 外部接口 / 数据库
```

### 约定式加载

`elpis-core` 会同时扫描框架的 `app/` 和业务项目的 `app/`，按目录自动注册：

| 目录 | 文件导出 | 注册结果 |
| --- | --- | --- |
| `app/controller/**/*.js` | `(app) => class` | `app.controller.userProfile` |
| `app/service/**/*.js` | `(app) => class` | `app.service.userProfile` |
| `app/router/**/*.js` | `(app, router) => {}` | 注册到 koa-router |
| `app/router-schema/**/*.js` | `{ [path]: { [method]: schema } }` | `app.routerSchema` |
| `app/middleware/**/*.js` | `(app) => async (ctx, next)` | `app.middlewares.apiSignVerify` |
| `app/extend/**/*.js` | `(app) => any` | `app.logger` |
| 根目录 `config/*.js` | object | `app.config` |

文件路径中的 `-`、`_` 会转成驼峰，例如：

```text
app/controller/user-profile.js  ->  app.controller.userProfile
```

业务 controller / service 可以继承框架基类：

```js
const { Controller } = require('@scccccccc/elpis');

module.exports = (app) => {
    const BaseController = Controller.Base(app);

    return class UserController extends BaseController {
        async get(ctx) {
            this.success(ctx, { id: 1 });
        }
    };
};
```

### 中间件顺序

框架与业务方的全局中间件都在 `app/middleware.js` 中注册，注册顺序决定了执行顺序：

```text
koa-static            静态资源
koa-nunjucks-2        模板渲染
koa-bodyparser        请求体解析
errorHandler          统一异常捕获
apiSignVerify         API 签名校验
apiParamsVerify       API 参数校验
projectHandler        project_key 校验
business middleware   业务全局中间件（可选）
koa-router            路由
```

## 后端开发

### API 约定

Controller 统一继承 `BaseController`，通过 `success` / `fail` 返回：

```js
// 成功
{
    success: true,
    data: {},
    metadata: {}
}

// 失败
{
    success: false,
    code: 442,
    message: '参数校验失败'
}
```

常见错误码：

| code | 含义 |
| --- | --- |
| `442` | 参数校验失败 |
| `445` | 签名错误 / 签名过期 |
| `446` | 缺少项目标识 |
| `50000` | 服务器内部错误或业务失败 |

### 接口签名

前端 `curl` 会为 `/api` 请求追加签名头：

```js
const st = Date.now();
const sSign = md5(`${signKey}_${st}`);
```

| Header | 说明 |
| --- | --- |
| `s_t` | 当前时间戳（毫秒） |
| `s_sign` | `md5(signKey + '_' + s_t)` |
| `project_key` | 项目标识，`/api/project` 相关接口使用 |

服务端 `apiSignVerify` 会校验签名，时间偏差超过 60 秒视为过期。目前 `signKey` 在前端和服务端各硬编码了一份，实际项目应改为从配置读取。

### 参数校验

`app/router-schema/**/*.js` 中按「路径 → 方法」声明 JSON Schema：

```js
module.exports = {
    '/api/project': {
        get: {
            query: {
                type: 'object',
                properties: {
                    project_key: { type: 'string' },
                },
                required: ['project_key'],
            },
        },
    },
};
```

`apiParamsVerify` 只会校验包含 `/api` 的请求，依次校验 `headers`、`body`、`query`、`params`。校验失败返回 `442`。

### 配置

配置按优先级合并：

```text
框架 config/config.default.js
  -> 业务 config/config.default.js
  -> 业务 config/config.<env>.js
```

`NODE_ENV` 支持 `local` / `beta` / `production`，对应文件：

```text
config/config.local.js
config/config.beta.js
config/config.prod.js
```

代码中通过 `app.env` 判断环境：

```js
app.env.isLocal();
app.env.isBeta();
app.env.isProd();
app.env.get();
```

日志扩展 `app.logger` 在本地直接输出到控制台，非本地环境通过 log4js 落盘到 `logs/application.log.<日期>`。

## 前端开发

### 页面入口

`app/pages/**/entry.*.js` 会被扫描为 Vite 多入口：

```text
app/pages/dashboard/entry.dashboard.js
  -> input:  entry.dashboard（绝对路径）
  -> dev:    http://127.0.0.1:9002/@fs/...（linked elpis）或 /app/pages/...
  -> prod:   app/public/dist/prod/js/entry.dashboard-<hash>.js
  -> tpl:    app/public/dist/entry.dashboard.tpl
  -> 页面:    /view/dashboard
```

每个入口负责创建 Vue 应用并注册路由，例如：

```js
import boot from '$elpisPages/boot.js';
import Dashboard from './dashboard.vue';

const routes = [
    {
        path: '/view/dashboard/schema',
        component: () => import('./complex-view/schema-view/schema-view.vue'),
    },
];

boot(Dashboard, { routes });
```

`boot.js` 会统一完成：

- 注册 Element Plus（含暗色主题变量）；
- 注册 Pinia；
- 使用 `createWebHistory()` 创建 history 模式路由；
- 等待 `router.isReady()` 后挂载 `#app`。

### 路径别名

| 别名 | 指向 |
| --- | --- |
| `$elpisPages` | `app/pages` |
| `$elpisWeidgets` | `app/pages/widget` |
| `$elpisWeidgetHeaderContainer` | header 小部件 |
| `$elpisWeidgetSchemaForm` | schema 表单小部件 |
| `$elpisWeidgetSchemaSearchBar` | schema 搜索条小部件 |
| `$elpisWeidgetSchemaTable` | schema 表格小部件 |
| `$elpisWeidgetSiderContainer` | 侧边栏容器 |
| `$elpisCommon` | `app/pages/common` |
| `$elpisUtils` | `app/pages/common/util.js` |
| `$elpisCurl` | `app/pages/common/curl.js` |
| `$elpisStore` | `app/pages/store` |
| `$elpisBoot` | `app/pages/boot.js` |

Vite 不再提供 `ProvidePlugin`，框架也不会往运行时注入全局变量。源码中需要显式 `import` 依赖（例如 `curl.js` 里的 `axios`、组件里的 `Vue` / `lodash`）。`.eslintrc` 的 `globals` 只影响静态检查，不会在浏览器里创建全局变量。

### Vite 构建

- 入口：框架 `app/pages/**/entry.*.js` + 业务 `app/pages/**/entry.*.js`，merge 后作为 `build.rollupOptions.input`；
- 配置：`app/vite/config/vite.base.js`，插件为 `vue()` + `elpisTplPlugin()`；
- 模板：`app/view/entry.tpl`，由 `elpis-tpl-plugin` 生成入口 tpl；
- 开发：`vite.createServer()` 跑在 `9002`，HMR 默认开启；linked elpis 的页面通过 `/@fs/` 提供，`server.fs.allow` 放行业务 cwd 和 elpis 包根；
- 生产：`vite.build()` 输出到 `app/public/dist/prod`，JS / CSS 分目录，`vendor` / `common` 手动分包，`esbuild.drop` 去掉 `console` / `debugger`；
- CJS 兼容：框架内仍有少量 CommonJS 模块（如默认 `router.js`、`libs/blank.js`），生产构建由 `commonjsOptions` 转换；业务扩展点推荐统一写成 ESM `export default`。

业务方不再维护 `app/webpack.config.js`。构建器统一收在 elpis 的 `app/vite/`，业务只通过页面入口和 `$business*` 扩展点接入。

### Vite 与 webpack 1.0 差异

| 维度 | webpack 1.0 | Vite Part1 |
| --- | --- | --- |
| 多入口 | 每个 entry 注册一个 `HtmlWebpackPlugin` | glob 扫描两棵树，merge 成 `rollupOptions.input` |
| tpl | `HtmlWebpackPlugin` 注入 bundle | `elpis-tpl-plugin` 的 `configureServer` / `generateBundle` 写 tpl |
| 开发 | Express `:9002` + dev / hot middleware | Vite `:9002` + HMR；Koa 默认 `:3343`，验收可用 `PORT=8080` |
| 生产 | webpack loader / plugin 链 + Terser | `vite.build`，输出 `js/`、`css/`、`assets/` |
| API | `frontendBuild(env)` | 签名不变，内部指向 `app/vite/dev.js` / `prod.js` |
| 业务扩展 | 合并 `app/webpack.config.js` | 构建器由 elpis 统一维护，业务使用页面入口和 `$business*` 别名 |

## Dashboard 配置

Dashboard 由「菜单配置 + JSON Schema + UI Option」驱动。Dashboard 的模型配置放在业务项目根目录的 `model/` 下，框架仓库中的 `model/index.js` 只负责加载和合并：

```text
model/
├─ business/
│  ├─ model.js                 # 模型基础配置
│  └─ project/
│     ├─ pdd.js                # 项目级覆盖
│     └─ taobao.js
└─ course/
   ├─ model.js
   └─ project/
      └─ bilibili.js
```

### 模型与项目

- `model/<modelKey>/model.js`：模型级基础配置；
- `model/<modelKey>/project/<projectKey>.js`：项目级配置；
- 加载时会自动注入 `model.key`、`project.key`、`project.modelKey`；
- 这里的 `homePage` 是前端路由，用于项目切换；`serverStart({ homePage })` 的 `homePage` 用于服务端路由兜底，两者不是同一个配置；
- `project` 会深度覆盖 `model`；数组按 `key` 合并：
  - model 有、project 也有的项：以 project 为准；
  - project 新增的项：追加；
  - model 有、project 没有的项：继承。

因此项目配置只需要写差异部分：

```js
// model/business/project/pdd.js
module.exports = {
    name: '并夕夕',
    desc: '并夕夕电商系统',
    homePage: '/schema?project_key=pdd&key=product',
    menu: [
        {
            key: 'product',
            name: '商品管理（并夕夕）',
        },
    ],
};
```

### 顶层结构

```js
module.exports = {
    model: 'dashboard',                 // 可选描述字段，当前不参与渲染逻辑
    name: '电商系统',                    // 模型 / 项目名称
    desc: '商品、订单、客户管理后台',     // 描述
    icon: '',                           // 图标（预留字段）
    homePage: '/schema?project_key=pdd&key=product', // 项目默认首页
    menu: [],                           // 菜单配置
};
```

### 菜单

菜单项分两种 `menuType`：

| menuType | 说明 | 关键字段 |
| --- | --- | --- |
| `group` | 分组，只负责展开子菜单 | `subMenu` |
| `module` | 可跳转模块 | `moduleType` + 对应配置 |

`moduleType` 支持：

| moduleType | 说明 | 配置 |
| --- | --- | --- |
| `sider` | 左侧菜单 + 内容区 | `siderConfig.menu` |
| `iframe` | 内嵌页面 | `iframeConfig.path` |
| `custom` | 自定义前端路由 | `customConfig.path` |
| `schema` | Schema 驱动的 CRUD 页面 | `schemaConfig` |

```js
{
    key: 'product',            // 菜单唯一标识
    name: '商品管理',           // 菜单名称
    menuType: 'module',
    moduleType: 'schema',
    schemaConfig: { /* ... */ },
}
```

`sider` 的 `siderConfig.menu` 可以继续嵌套 `group` / `module`。

`custom` 需要业务方在 Dashboard 路由扩展中注册对应组件：

```js
// app/pages/dashboard/router.js
export default ({ routes, siderRoutes }) => {
    routes.push({
        path: '/view/dashboard/todo',
        component: () => import('./todo-view/todo-view.vue'),
    });

    siderRoutes.push({
        path: 'todo',
        component: () => import('./todo-view/todo-view.vue'),
    });
};
```

### schemaConfig

```js
schemaConfig: {
    api: '/api/project/product', // 数据源，遵循 RESTful 约定
    schema: {
        type: 'object',
        properties: { /* 字段配置 */ },
        required: ['product_name'], // 必填字段
    },
    tableConfig: {
        headerButtons: [],
        rowButtons: [],
    },
    componentConfig: {
        createForm: {},
        editForm: {},
        detailPannel: {},
    },
}
```

### 字段 Option

字段使用 JSON Schema 描述类型，再通过 `${comName}Option` 提供不同视图的 UI 配置：

```js
product_name: {
    type: 'string',
    title: '商品名称',       // 也兼容 label
    tableOption: {
        width: 200,
        'show-overflow-tooltip': true,
        visible: true,       // 兼容旧拼写 visiable
        toFixed: 2,          // 数字保留小数位
    },
    searchOption: {
        comType: 'input',
        default: '',
    },
    createFormOption: {
        comType: 'input',
        required: true,
        default: '',
        disabled: false,
        visible: true,
    },
    editFormOption: {
        comType: 'input',
    },
    detailPannelOption: {
        comType: 'input',
    },
},
```

命名规则很重要：

- `tableOption` → 表格列配置；
- `searchOption` → 搜索项配置；
- `createFormOption` / `editFormOption` / `detailPannelOption` → 对应动态组件配置；
- 框架会把 `${comName}Option` 提取成统一的 `option` 传给子组件；
- **只有配置了对应 Option 的字段，才会出现在该视图中**。

字段级 Option 会透传给 Element Plus 组件，下面这些是框架额外处理的：

| 字段 | 说明 |
| --- | --- |
| `comType` | 控件类型，决定渲染哪个子组件 |
| `required` | 是否必填；顶层 `required` 数组中的字段会写入 `option.required` |
| `default` | 默认值 |
| `disabled` | 是否禁用 |
| `visible` / `visiable` | 是否展示 |
| `enumList` | `select` 的枚举项：`[{ label, value }]` |
| `api` | `dynamicSelect` 的动态数据源，返回 `[{ label, value }]` |
| `toFixed` | 表格数字列保留小数位 |

内置控件类型：

| 视图 | comType |
| --- | --- |
| 搜索条 | `input`、`select`、`dynamicSelect`、`dateRange` |
| 表单 | `input`、`inputNumber`、`select`、`addressCascader` |
| 表格 / 详情 | 表格列为普通 `el-table-column` 配置；详情按 `comType` 将 `select` 值转为 `enumList` 文本 |

`dateRange` 的 `default` 是 `[start, end]`，提交时会展开成 `<key>_start` 和 `<key>_end` 两个参数。

### 表格与按钮

`tableConfig.headerButtons` 是表格上方按钮，`tableConfig.rowButtons` 是行操作按钮：

```js
tableConfig: {
    headerButtons: [
        {
            label: '新增商品',
            eventKey: 'showComponent',
            eventOption: { comName: 'createForm' },
            type: 'primary',
        },
    ],
    rowButtons: [
        {
            label: '查看',
            eventKey: 'showComponent',
            eventOption: { comName: 'detailPannel' },
        },
        {
            label: '修改',
            eventKey: 'showComponent',
            eventOption: { comName: 'editForm' },
        },
        {
            label: '删除',
            eventKey: 'remove',
            eventOption: {
                params: {
                    product_id: 'schema::product_id',
                },
            },
        },
    ],
},
```

内置按钮事件：

| eventKey | 行为 |
| --- | --- |
| `showComponent` | 打开 `eventOption.comName` 对应的动态组件，并把当前行数据传给组件的 `show(rowData)` |
| `remove` | 弹出确认框，调用 `DELETE api` 删除数据 |

`remove` 的 `params` 规则：

- 值形如 `schema::product_id`：从当前行数据中取 `product_id`；
- 其他值：作为固定参数。

### 动态组件

`componentConfig` 的 key 对应动态组件，内置三个：

```js
componentConfig: {
    createForm: {
        title: '新增商品',
        saveBtnText: '保存商品',
    },
    editForm: {
        mainKey: 'product_id',
        title: '编辑商品',
        saveBtnText: '保存商品',
    },
    detailPannel: {
        mainKey: 'product_id',
        title: '商品详情',
        column: 1,
    },
},
```

| 组件 | 行为 |
| --- | --- |
| `createForm` | `POST api` 创建数据，提交 `createFormOption` 构建出的表单 |
| `editForm` | 先用 `GET api?<mainKey>=<value>` 回显，再 `PUT api` 保存 |
| `detailPannel` | 用 `GET api?<mainKey>=<value>` 获取详情，按 `detailPannelOption` 展示 |

自定义组件需要在业务方的 `component-config.js` 中注册，并暴露 `name` / `show`：

```vue
<script setup>
const name = 'uploadForm';

const show = (rowData) => {
    // 打开抽屉 / 弹窗，使用 rowData
};

defineExpose({ name, show });
</script>
```

保存成功后可通过 `emit('command', { event: 'loadTableData' })` 通知表格刷新。

### 数据接口约定

`schemaConfig.api` 是数据源基地址，内置组件按 RESTful 约定请求：

| 操作 | 请求 |
| --- | --- |
| 列表 | `GET {api}/list?page=1&size=10` |
| 新增 | `POST {api}` |
| 详情 | `GET {api}?<mainKey>=<value>` |
| 编辑 | `PUT {api}` |
| 删除 | `DELETE {api}` |

列表接口返回：

```js
{
    success: true,
    data: [],
    metadata: {
        total: 100,
    },
}
```

表格会读取 `metadata.total` 或 `metadata.totalCount` 作为分页总数。

### 完整示例

```js
// model/business/model.js
module.exports = {
    model: 'dashboard',
    name: '电商系统',
    desc: '商品管理示例',
    menu: [
        {
            key: 'product',
            name: '商品管理',
            menuType: 'module',
            moduleType: 'schema',
            schemaConfig: {
                api: '/api/project/product',
                schema: {
                    type: 'object',
                    properties: {
                        product_id: {
                            type: 'string',
                            title: '商品ID',
                            tableOption: { width: 220 },
                            editFormOption: { comType: 'input', disabled: true },
                            detailPannelOption: { comType: 'input' },
                        },
                        product_name: {
                            type: 'string',
                            title: '商品名称',
                            tableOption: { width: 200, 'show-overflow-tooltip': true },
                            searchOption: { comType: 'input' },
                            createFormOption: { comType: 'input' },
                            editFormOption: { comType: 'input' },
                            detailPannelOption: { comType: 'input' },
                        },
                        status: {
                            type: 'string',
                            title: '状态',
                            tableOption: { width: 120 },
                            searchOption: {
                                comType: 'select',
                                enumList: [
                                    { label: '上架', value: '1' },
                                    { label: '下架', value: '0' },
                                ],
                            },
                            createFormOption: {
                                comType: 'select',
                                enumList: [
                                    { label: '上架', value: '1' },
                                    { label: '下架', value: '0' },
                                ],
                            },
                            detailPannelOption: {
                                comType: 'select',
                                enumList: [
                                    { label: '上架', value: '1' },
                                    { label: '下架', value: '0' },
                                ],
                            },
                        },
                    },
                    required: ['product_name'],
                },
                tableConfig: {
                    headerButtons: [
                        {
                            label: '新增商品',
                            eventKey: 'showComponent',
                            eventOption: { comName: 'createForm' },
                            type: 'primary',
                        },
                    ],
                    rowButtons: [
                        {
                            label: '查看',
                            eventKey: 'showComponent',
                            eventOption: { comName: 'detailPannel' },
                        },
                        {
                            label: '修改',
                            eventKey: 'showComponent',
                            eventOption: { comName: 'editForm' },
                        },
                        {
                            label: '删除',
                            eventKey: 'remove',
                            eventOption: {
                                params: { product_id: 'schema::product_id' },
                            },
                        },
                    ],
                },
                componentConfig: {
                    createForm: {
                        title: '新增商品',
                        saveBtnText: '保存商品',
                    },
                    editForm: {
                        mainKey: 'product_id',
                        title: '编辑商品',
                        saveBtnText: '保存商品',
                    },
                    detailPannel: {
                        mainKey: 'product_id',
                        title: '商品详情',
                    },
                },
            },
        },
    ],
};
```

## 业务扩展

框架为业务方预留了以下扩展点。业务文件存在时指向业务文件，不存在时回退到空模块，不影响框架自身构建。

| 扩展能力 | 业务文件 | Vite 别名 |
| --- | --- | --- |
| Dashboard 路由 | `app/pages/dashboard/router.js` | `$businessDashboardRouterConfig` |
| Dashboard 动态组件 | `app/pages/dashboard/complex-view/schema-view/components/component-config.js` | `$businessComponentConfig` |
| 表单控件 | `app/pages/widgets/schema-form/form-item-config.js` | `$businessFormItemConfig` |
| 搜索控件 | `app/pages/widgets/schema-search-bar/search-item-config.js` | `$businessSearchItemConfig` |

### 动态组件

```js
// 业务方 component-config.js
import uploadForm from './upload-form/upload-form.vue';

export default {
    uploadForm: {
        component: uploadForm,
    },
};
```

框架会把业务配置和内置组件合并：

```js
export default {
    ...componentConfig,
    ...BusinessComponentConfig,
};
```

### 表单 / 搜索控件

业务方只需按 `comType` 注册组件：

```js
// 业务方 form-item-config.js
import demoFormItem from './complex-view/demo-form-item/demo-form-item.vue';

export default {
    demoFormItem: {
        component: demoFormItem,
    },
};
```

然后在 model 中使用：

```js
demoItem: {
    type: 'string',
    editFormOption: {
        comType: 'demoFormItem',
    },
},
```

搜索控件同理：在 `search-item-config.js` 中注册 `comType`，再在字段的 `searchOption.comType` 中使用。

### Dashboard 路由

业务方的 `router.js` 使用 ESM 默认导出，会收到当前路由表：

```js
export default ({ routes, siderRoutes }) => {
    // 头部菜单路由
    routes.push({
        path: '/view/dashboard/todo',
        component: () => import('./todo-view/todo-view.vue'),
    });

    // 侧边栏子路由
    siderRoutes.push({
        path: 'todo',
        component: () => import('./todo-view/todo-view.vue'),
    });
};
```

> 业务方页面是 ESM + Vue SFC，由 Vite 编译。不要在 Node 侧直接 `require` 这些文件；`$business*` 扩展点统一写成 ESM `export default`，生产构建由 Rollup 处理。

## Part1 收尾

### 完成 checklist

- [x] `app/vite/` 目录与 dev / prod / config / plugin / libs 骨架
- [x] 框架 + 业务双入口扫描，写入 `rollupOptions.input`
- [x] Vue SFC、Less、CSS 插件与 alias / dedupe / extensions
- [x] dev tpl：`configureServer` 写 `http://127.0.0.1:9002/...` 绝对 URL
- [x] linked elpis 页面使用 `/@fs/`，`server.fs.allow` 放行框架根目录
- [x] prod build：`vite.build` 输出 `js/`、`css/`、`assets/`
- [x] prod tpl：`generateBundle` 注入 `/dist/prod/...`
- [x] `frontendBuild(env)` 只指向 `app/vite/dev.js` / `prod.js`
- [x] 删除 `app/webpack/` 与 webpack-only 依赖
- [x] README 更新为 Vite 双终端、npm link、差异对照
- [ ] M5：9002 HMR 浏览器回归
- [ ] M7：8080 dashboard 全链路 CRUD 回归

> 最后两项依赖 demo 的真实浏览器和接口回归，代码与构建侧已完成。

## 开发规范

git 提交规范：

| 类型 | 说明 |
| --- | --- |
| `feat` | 新功能（feature） |
| `fix` | 修补 bug |
| `docs` | 文档（documentation） |
| `style` | 格式（不影响代码运行的变动） |
| `refactor` | 重构（既不是新增功能，也不是修改 bug） |
| `test` | 增加测试 |
| `chore` | 构建过程或辅助工具的变动 |

## 注意事项

### 路由模式

前端路由使用 history 模式。hash 模式（`#/xxx`）不利于 SSR 场景，因为 `#` 后面的参数不会发送到服务器，服务端无法感知并注入首屏变量。

使用 history 模式时，服务端需要把 `/view/:page/*` 的请求都交给页面控制器，框架已在 `app/router/view.js` 中处理：

```text
/view/:page
/view/:page/:path(.*)
```

未匹配到任何路由时，框架会重定向到 `serverStart({ homePage })` 配置的地址；未配置 `homePage` 则返回 404。

### project_key 传递链路

```text
URL query (?project_key=pdd)
  -> ViewController.render 注入模板
  -> <input id="project_key"> 隐藏域
  -> window.project_key
  -> 前端 curl 追加 project_key 请求头
  -> 服务端 projectHandler 校验
```

### 其他

- `.env*`、`logs/`、`dist` 已在 `.gitignore` 中忽略；
- 框架包使用 CommonJS（`"type": "commonjs"`），业务页面和组件配置使用 ESM，由 Vite 编译；
- Vite 生产构建会清空 `app/public/dist/prod`；同级的入口 tpl 由插件重新生成，不会被清空。

## License

ISC
