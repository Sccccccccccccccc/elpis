/**
 * 业务方 dashboard 路由扩展的默认实现（空实现）。
 *
 * 业务项目可以在自己的 <项目根目录>/app/pages/dashboard/router.js 中覆盖它，
 * webpack.base.js 里的 $businessDashboardRouterConfig 别名会优先指向业务项目中的该文件；
 * 在框架仓库内单独构建时，则会落到这个默认文件，保证构建不因缺文件而失败。
 *
 * @param {{ routes: Array, siderRoutes: Array }} config
 */
module.exports = ({ routes, siderRoutes }) => {}
