/**
 * Vite 生产构建
 */
const { build, mergeConfig } = require('vite');
const { baseConfig } = require('./config/vite.base.js');
const prodConfig = require('./config/vite.prod.js');

module.exports = async () => {
  const result = await build(mergeConfig(baseConfig, prodConfig));
  const bundles = Array.isArray(result) ? result : [result];

  bundles.forEach((bundle) => {
    (bundle.output || []).forEach((file) => {
      console.log(`[vite] ${file.fileName}`);
    });
  });
};
