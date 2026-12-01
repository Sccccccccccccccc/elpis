/**
 * Vite 生产配置
 */
const path = require('path');

const isNodeModule = (id) => id.includes('/node_modules/');
const isCommonModule = (id) => /[\\/](common|widgets)[\\/]/.test(id);

module.exports = {
  build: {
    // 框架内仍有 CommonJS 源码（dashboard/router.js、libs/blank.js），
    // 需要让 Rollup 在构建时做 CJS → ESM 转换。
    commonjsOptions: {
      include: [/node_modules/, /app[\\/](pages|vite)[\\/]/],
      transformMixedEsModules: true,
    },
    outDir: path.resolve(process.cwd(), 'app/public/dist/prod'),
    rollupOptions: {
      output: {
        entryFileNames: 'js/[name]-[hash].js',
        chunkFileNames: 'js/[name]-[hash].js',
        assetFileNames: (assetInfo) => {
          const name = (assetInfo.names && assetInfo.names[0]) || assetInfo.name || '';
          return name.endsWith('.css')
            ? 'css/[name]-[hash][extname]'
            : 'assets/[name]-[hash][extname]';
        },
        manualChunks(id) {
          if (isNodeModule(id)) {
            return 'vendor';
          }
          if (isCommonModule(id)) {
            return 'common';
          }
          return undefined;
        },
      },
    },
  },
  esbuild: {
    drop: ['console', 'debugger'],
  },
};
