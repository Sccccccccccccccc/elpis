/**
 * 临时对比脚本（T4 Service 迁移）
 *
 * 用法：npm run build && node scripts/verify-project-service.js
 * 对照 1.0 app/service/project.js 与 dist/modules/project 的 ProjectService.getList()。
 * 只用于本拍对比，收尾删除；故意放 scripts/，根 tsconfig 只 include src/。
 */
const fs = require('fs');
const path = require('path');

const rootDir = path.resolve(__dirname, '..');
const demoDir = path.resolve(rootDir, '..', 'elpis-demo');
const demoModelDir = path.join(demoDir, 'model');

if (!fs.existsSync(demoModelDir)) {
  console.log('skip: 同级 elpis-demo 不存在或没有 model/，跳过对比');
  process.exit(0);
}

const nestServicePath = path.join(rootDir, 'dist', 'modules', 'project', 'project.service.js');
const nestModelServicePath = path.join(rootDir, 'dist', 'modules', 'project', 'model.service.js');

if (!fs.existsSync(nestServicePath) || !fs.existsSync(nestModelServicePath)) {
  console.log('dist/modules/project/*.js 不存在，请先执行 npm run build');
  process.exit(1);
}

// model/index.js 按 process.cwd()/model 扫描业务模型，1.0 和 Nest 都必须先切到业务仓
process.chdir(demoDir);

const fakeApp = { config: {} };
const KoaProjectService = require('../app/service/project.js')(fakeApp);
const { ProjectService: NestProjectService } = require(nestServicePath);
const { ModelService: NestModelService } = require(nestModelServicePath);

const koaService = new KoaProjectService();
const nestService = new NestProjectService(new NestModelService());

// 1.0 getList 内部会 console.log 整份 project，对比期间静音，避免刷屏
const originalLog = console.log;
let koaList;
let nestList;

try {
  console.log = () => {};
  koaList = koaService.getList({});
  nestList = nestService.getList({});
} finally {
  console.log = originalLog;
}

const koaJson = JSON.stringify(koaList);
const nestJson = JSON.stringify(nestList);

console.log('[1.0] keys', koaList.map((x) => x.key), 'json.length', koaJson.length);
console.log('[Nest] keys', nestList.map((x) => x.key), 'json.length', nestJson.length);

const matched = koaJson === nestJson;
console.log('match: ' + matched);

if (!koaList.length || !nestList.length || koaJson.length === 2 || nestJson.length === 2) {
  process.exit(1);
}

process.exit(matched ? 0 : 1);
