/**
 * Vite 基础配置
 *
 * 入口扫描：框架页面 + 业务页面，merge 后作为 rollup input。
 */
const fs = require('fs');
const glob = require('glob');
const path = require('path');
const vue = require('@vitejs/plugin-vue');
const elpisTplPlugin = require('../plugins/elpis-tpl-plugin');

// 框架自身页面目录
const elpisPagesDir = path.resolve(__dirname, '../../pages');
// 业务项目页面目录（以启动构建时的 cwd 为准）
const businessPagesDir = path.resolve(process.cwd(), './app/pages');

// 业务方扩展配置不存在时的空模块
const blankModulePath = path.resolve(__dirname, '../libs/blank.js');

// 业务方扩展配置：存在则指向业务文件，否则回退到空模块。
function resolveBusinessConfig(relativePath) {
  const target = path.resolve(process.cwd(), relativePath);
  return fs.existsSync(target) ? target : blankModulePath;
}

// 构造入口的数据结构：{ 'entry.dashboard': '绝对路径' }
function handleFile(file, entries = {}) {
  const entryName = path.basename(file, '.js');
  entries[entryName] = path.resolve(file);
  return entries;
}

function scanEntries() {
  const allEntries = {};

  // 获取 elpis/app/pages 目录下，所有入口文件（entry.xxx.js）
  const elpisEntryFileList = path.resolve(elpisPagesDir, '**/entry.*.js');
  glob.sync(elpisEntryFileList).forEach((entryFile) => {
    handleFile(entryFile, allEntries);
  });

  // 在框架仓库内自测时 cwd 正好就是框架目录，二者相同，跳过即可，
  // 避免同一棵页面树被扫描两次。
  if (businessPagesDir !== elpisPagesDir) {
    // 获取 业务项目/app/pages 目录下，所有入口文件（entry.xxx.js）
    const businessEntryFileList = path.resolve(businessPagesDir, '**/entry.*.js');
    glob.sync(businessEntryFileList).forEach((entryFile) => {
      handleFile(entryFile, allEntries);
    });
  }

  return allEntries;
}

const allEntries = scanEntries();

// 框架页面与组件别名，保持与 webpack resolve.alias 的 key 一致
const alias = {
  // 页面根目录
  '$elpisPages': elpisPagesDir,
  // 与 webpack 的 key 保持一致（框架内拼写为 Weidgets）
  '$elpisWeidgets': path.resolve(elpisPagesDir, 'widget'),

  // 小部件级别名：直接指向组件入口文件
  '$elpisWeidgetHeaderContainer': path.resolve(elpisPagesDir, 'widget/header-container/header-container.vue'),
  '$elpisWeidgetSchemaForm': path.resolve(elpisPagesDir, 'widget/schema-form/schema-form.vue'),
  '$elpisWeidgetSchemaSearchBar': path.resolve(elpisPagesDir, 'widget/schema-search-bar/schema-search-bar.vue'),
  '$elpisWeidgetSchemaTable': path.resolve(elpisPagesDir, 'widget/schema-table/schema-table.vue'),
  '$elpisWeidgetSiderContainer': path.resolve(elpisPagesDir, 'widget/sider-container/sider-container.vue'),

  '$elpisCommon': path.resolve(elpisPagesDir, 'common'),
  '$elpisUtils': path.resolve(elpisPagesDir, 'common/util.js'),
  '$elpisCurl': path.resolve(elpisPagesDir, 'common/curl.js'),
  '$elpisStore': path.resolve(elpisPagesDir, 'store'),
  '$elpisBoot': path.resolve(elpisPagesDir, 'boot.js'),

  // 第三方依赖统一指向 elpis 的 node_modules
  'vue': require.resolve('vue'),

  // 业务方扩展配置，不存在时回退到 empty module
  '$businessDashboardRouterConfig': resolveBusinessConfig('./app/pages/dashboard/router.js'),
  '$businessComponentConfig': resolveBusinessConfig('./app/pages/dashboard/complex-view/schema-view/components/component-config.js'),
  '$businessFormItemConfig': resolveBusinessConfig('./app/pages/widgets/schema-form/form-item-config.js'),
  '$businessSearchItemConfig': resolveBusinessConfig('./app/pages/widgets/schema-search-bar/search-item-config.js'),
};

const baseConfig = {
  plugins: [vue(), elpisTplPlugin()],
  css: {
    preprocessorOptions: {
      less: {
        // webpack 侧 less-loader 未关闭 inline JS，保持一致
        javascriptEnabled: true,
      },
    },
  },
  resolve: {
    alias,
    dedupe: ['vue'],
    extensions: ['.js', '.vue', '.less', '.css'],
  },
  build: {
    rollupOptions: {
      input: allEntries,
    },
  },
};

// 项目 package.json 为 commonjs，保持 module.exports，保证可直接 require。
module.exports = {
  allEntries,
  baseConfig,
};
