// 引入elpis-core
const ElpisCore = require('./elpis-core');

module.exports = {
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

// 仅当直接执行本文件（npm run dev/beta/prod）时才自启动；
// 被其他项目 require 时不能有副作用，否则会与 serverStart() 重复监听同一端口
if (require.main === module) {
    ElpisCore.start({
        name: 'elpis',
        homePage: '/view/project-list'
    });
}