/**
 * elpis-tpl-plugin
 *
 * dev：为每个 entry 生成服务端渲染用 .tpl，脚本使用 9002 绝对 URL。
 * prod：按构建产物为每个 entry 注入 css/js 引用。
 */
const fs = require('fs');
const path = require('path');

const DEV = 'http://127.0.0.1:9002';
const PROD_BASE = '/dist/prod';

// 生成 Vite dev server 可访问的模块路径：
// - cwd 内：/app/pages/...
// - cwd 外（npm link 的 elpis）：/@fs/C:/.../elpis/app/pages/...
function toEntryModulePath(entryFile) {
  const relativePath = path.relative(process.cwd(), entryFile);
  const normalizedRelativePath = relativePath.split(path.sep).join('/');

  if (relativePath.startsWith('..')) {
    const normalizedEntryFile = entryFile.split(path.sep).join('/');
    return `/@fs/${normalizedEntryFile}`;
  }

  return `/${normalizedRelativePath}`;
}

function normalizeId(id) {
  return String(id).split('\\').join('/');
}

function injectBefore(html, tag, content) {
  if (html.includes(tag)) {
    return html.replace(tag, `${content}\n${tag}`);
  }
  return `${html}\n${content}`;
}

// 注入到 </body> 前，与 HtmlWebpackPlugin 的默认注入位置一致
function injectDevScripts(template, entryModulePath) {
  const scripts = [
    `<script type="module" src="${DEV}/@vite/client"></script>`,
    `<script type="module" src="${DEV}${entryModulePath}"></script>`,
  ].join('\n');

  return injectBefore(template, '</body>', scripts);
}

// 找到 entry 对应的 Rollup chunk
function findEntryChunk(bundle, entryName, entryFile) {
  const normalizedEntryFile = normalizeId(entryFile);

  return Object.values(bundle).find((item) => {
    if (item.type !== 'chunk' || !item.isEntry) {
      return false;
    }
    if (item.name === entryName) {
      return true;
    }
    return item.facadeModuleId && normalizeId(item.facadeModuleId) === normalizedEntryFile;
  });
}

// 递归收集 entry 及其静态依赖的 CSS，依赖的 CSS 排在前面
function collectCss(chunk, bundle, collected = new Set()) {
  (chunk.imports || []).forEach((file) => {
    const imported = bundle[file];
    if (imported && imported.type === 'chunk') {
      collectCss(imported, bundle, collected);
    }
  });

  const importedCss = chunk.viteMetadata && chunk.viteMetadata.importedCss;
  if (importedCss) {
    importedCss.forEach((file) => collected.add(file));
  }

  return [...collected];
}

function injectProdAssets(template, { cssFiles, jsFile }) {
  let output = template;

  if (cssFiles.length) {
    const links = cssFiles
      .map((file) => `<link rel="stylesheet" href="${PROD_BASE}/${file}">`)
      .join('\n');
    output = injectBefore(output, '</head>', links);
  }

  const script = `<script type="module" src="${PROD_BASE}/${jsFile}" crossorigin></script>`;
  return injectBefore(output, '</body>', script);
}

module.exports = () => ({
  name: 'elpis-tpl-plugin',

  configureServer() {
    // 延迟 require，避免 vite.base.js -> plugin -> vite.base.js 循环依赖
    const { allEntries } = require('../config/vite.base.js');
    const templatePath = path.resolve(__dirname, '../../view/entry.tpl');
    const template = fs.readFileSync(templatePath, 'utf8');

    Object.entries(allEntries).forEach(([entryName, entryFile]) => {
      const outputPath = path.resolve(process.cwd(), './app/public/dist', `${entryName}.tpl`);
      const entryModulePath = toEntryModulePath(entryFile);

      fs.mkdirSync(path.dirname(outputPath), { recursive: true });
      fs.writeFileSync(outputPath, injectDevScripts(template, entryModulePath));
    });
  },

  generateBundle(options, bundle) {
    // 延迟 require，避免 vite.base.js -> plugin -> vite.base.js 循环依赖
    const { allEntries } = require('../config/vite.base.js');
    const templatePath = path.resolve(__dirname, '../../view/entry.tpl');
    const template = fs.readFileSync(templatePath, 'utf8');

    Object.entries(allEntries).forEach(([entryName, entryFile]) => {
      const entryChunk = findEntryChunk(bundle, entryName, entryFile);
      if (!entryChunk) {
        throw new Error(`[elpis-tpl-plugin] 未找到入口 chunk: ${entryName}`);
      }

      const outputPath = path.resolve(process.cwd(), './app/public/dist', `${entryName}.tpl`);
      const cssFiles = collectCss(entryChunk, bundle);

      fs.mkdirSync(path.dirname(outputPath), { recursive: true });
      fs.writeFileSync(
        outputPath,
        injectProdAssets(template, { cssFiles, jsFile: entryChunk.fileName })
      );
    });
  },
});
