const assert = require('assert');
const fs = require('fs');
const path = require('path');
const superTest = require('supertest');
const md5 = require('md5');
const jwt = require('jsonwebtoken');

require('reflect-metadata');

// 框架 dist 与同级 demo 都存在才跑；否则 skip（不访问网络，也不启动固定端口）
const frameworkDist = path.resolve(__dirname, '..', '..', 'dist', 'app.module.js');
const demoDir = path.resolve(__dirname, '..', '..', '..', 'elpis-demo');
const hasBuild = fs.existsSync(frameworkDist);
const hasDemo = fs.existsSync(path.join(demoDir, 'model'));

const signKey = 'klx05hb3n1c9ujp8uhxbs2ikkiowp212';
const cookieName = 'elpis_auth';

function sign(request) {
  const st = Date.now();
  return request
    .set('s_t', String(st))
    .set('s_sign', md5(`${signKey}_${st}`));
}

(hasBuild && hasDemo ? describe : describe.skip)('-------project 相关接口测试（Nest）', function () {
  this.timeout(60000);

  let app;
  let request;
  let token;
  let projectList = [];

  before(async () => {
    process.env._ENV = 'local';
    process.chdir(demoDir);

    const { NestFactory } = require('@nestjs/core');
    const { AppModule } = require('../../dist/app.module.js');
    const { ElpisModule } = require('../../dist/elpis.module.js');

    app = await NestFactory.create(
      AppModule.register({ name: 'elpis-demo', homePage: '/view/project-list' }),
      { logger: false },
    );
    ElpisModule.configureStatic(app);
    await app.init();

    request = superTest(app.getHttpServer());

    const modelList = require('../../model/index.js')({});
    modelList.forEach((modelItem) => {
      const { project } = modelItem;
      for (const key in project) {
        projectList.push(project[key]);
      }
    });
    assert(projectList.length > 0, 'demo model 没有 project 配置');

    const secret = process.env.ELPIS_AUTH_SECRET || 'elpis-demo-local-only-secret';
    token = jwt.sign(
      { sub: 'test-user', email: 'test@example.com', name: 'test' },
      secret,
      { algorithm: 'HS256', expiresIn: 60 * 60 },
    );
  });

  after(async () => {
    if (app) {
      await app.close();
    }
  });

  it('GET /api/project with project_key', async () => {
    for (const projectItem of projectList) {
      const { key: projectKey } = projectItem;

      let tmpRequest = request
        .get('/api/project')
        .set('Cookie', `${cookieName}=${token}`)
        .query({ project_key: projectKey });
      tmpRequest = sign(tmpRequest);

      const res = await tmpRequest;
      assert.strictEqual(res.body.success, true);

      const resData = res.body.data;
      assert.strictEqual(resData.key, projectKey);
      assert(resData.modelKey);
      assert(resData.name);
      assert(resData.desc !== undefined);
      assert(resData.homePage !== undefined);

      resData.menu.forEach((menuItem) => checkMenuItem(menuItem));
    }

    function checkMenuItem(menuItem) {
      assert(menuItem.key);
      assert(menuItem.name);
      assert(menuItem.menuType);

      if (menuItem.menuType === 'group') {
        assert(menuItem.subMenu !== undefined);
        menuItem.subMenu.forEach((subMenuItem) => checkMenuItem(subMenuItem));
      }
      if (menuItem.menuType === 'module') {
        checkModule(menuItem);
      }
    }

    function checkModule(moduleItem) {
      const { moduleType } = moduleItem;
      assert(moduleType);

      if (moduleType === 'sider') {
        const { siderConfig } = moduleItem;
        assert(siderConfig);
        assert(siderConfig.menu);
        siderConfig.menu.forEach((siderMenuItem) => checkMenuItem(siderMenuItem));
      }
      if (moduleType === 'custom') {
        const { customConfig } = moduleItem;
        assert(customConfig);
        assert(customConfig.path !== undefined);
      }
      if (moduleType === 'iframe') {
        const { iframeConfig } = moduleItem;
        assert(iframeConfig);
        assert(iframeConfig.path !== undefined);
      }
      if (moduleType === 'schema') {
        const { schemaConfig } = moduleItem;
        assert(schemaConfig);
        assert(schemaConfig.api !== undefined);
        assert(schemaConfig.schema !== undefined);
      }
    }
  });
});
