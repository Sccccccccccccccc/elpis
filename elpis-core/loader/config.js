/**
 * config loader
 * @param {object} app Koa 实例
 * 
 * 配置区分 本地/测试/生产环境
 * 通过env环境读取不同文件配置 env.config
 * env.config 覆盖 default.config 加载到 app.config
 * 
 * 目录下对应的config配置
 * 默认配置 config/config.default.js
 * 本地配置 config/config.local.js
 * 测试配置 config/config.beta.js
 * 生产配置 config/config.prod.js
 */

const path = require("path")
const { sep } = path

module.exports = (app) => {
    // elpis config 目录及相关文件
    const elpisDefaultConfigPath = path.resolve(__dirname, `..${sep}..${sep}config`);
    let defaultConfig = require(path.resolve(elpisDefaultConfigPath, `.${sep}config.default.js`))

    // 找到 config/ 目录
    const configPath = path.resolve(app.baseDir, `.${sep}config`)

    // 业务 config 目录及相关文件
    const businessConfigPath = path.resolve(process.cwd(), `.${sep}config`)
    try {
        defaultConfig = {
            ...defaultConfig,
            ...require(path.resolve(businessConfigPath, `.${sep}config.default.js`))
        }
    } catch(e) {
        console.log(' config.default.js 文件不存在 ', businessConfigPath, sep)
    }

    // 获取 env.config
    let envConfig = {};
    try {

        if(app.env.isLocal()) {
            envConfig = require( path.resolve(businessConfigPath, `.${sep}config.local.js`));
        }else if(app.env.isBeta()) {
            envConfig = require( path.resolve(businessConfigPath, `.${sep}config.beta.js`));
        }else if(app.env.isProd()) {
            envConfig = require( path.resolve(businessConfigPath, `.${sep}config.prod.js`));
        }

    }catch(e) {
        console.log(' env.config.js 文件不存在', e.message)
    }

    // 覆盖并加载config配置
    app.config = Object.assign({}, defaultConfig, envConfig);

    // 只打印环境名和配置项名称（key），不打印任何配置值：
    // 配置里可能含数据库连接串、密码、密钥，一旦落到日志就等于泄露
    console.log(`[config] 配置加载完成 env=${app.env.get()} keys=${Object.keys(app.config).join(',')}`);
    
}