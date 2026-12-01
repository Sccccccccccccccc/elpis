/**
 * Vite 开发服务
 */
const { createServer, mergeConfig } = require('vite');
const { baseConfig } = require('./config/vite.base.js');
const devConfig = require('./config/vite.dev.js');

module.exports = async () => {
  const server = await createServer(mergeConfig(baseConfig, devConfig));

  await server.listen();
  console.log('http://127.0.0.1:9002');
};
