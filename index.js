// 引入elpis-core
const ElpisCore = require('./elpis-core');
// 引入前端工程化构建方法
const FEBUildDev = require('./app/webpack/libs/dev.js')
const FEBuildProd = require('./app/webpack/libs/prod.js')

module.exports = {

    /**
     * 服务端基础
     */
    Controller: {
        Base: require('./app/controller/base.js')
    },
    Service: {
        Base: require('./app/service/base.js')
    },

    /**
     * 编译构建前端工程
     * @param env 环境变量，local | production
     */
    frontendBuild(env){
        if( env === 'local' ){
            FEBUildDev();
        }else if( env === 'production' ){
            FEBuildProd();
        }
    },

    /**
     * 启动 elpis 框架
     * @param {*} options 透传到 elpis-core 的参数
     * @returns 
     */
    serverStart( options = {} ){
        const app = ElpisCore.start(options);
        return app;
    }
}