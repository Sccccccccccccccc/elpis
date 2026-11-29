/**
 * webpack5 基础配置
 *
 */
const glob = require("glob");
const path = require("path");
const fs = require("fs");
const webpack = require("webpack");
const merge = require('webpack-merge');
const { VueLoaderPlugin } = require("vue-loader");
const HtmlWebpackPlugin = require("html-webpack-plugin");

// 框架自身页面目录
const elpisPagesDir = path.resolve(__dirname, "../../pages");
// 业务项目页面目录（以启动构建时的 cwd 为准）
const businessPagesDir = path.resolve(process.cwd(), "app/pages");

// 动态构造 elpisPageEntries
const elpisPageEntries = {};
const elpisHtmlWebpackPluginList = [];
// 获取 elpis/app/pages 目录下，所有入口文件（entry.xxx.js）
const elpisEntryFileList = path.resolve(__dirname, "../../pages/**/entry.*.js");
glob.sync(elpisEntryFileList).forEach((entryFile) => {
    handleFile(entryFile, elpisPageEntries, elpisHtmlWebpackPluginList)
})

// 动态构造 businessPageEntries, businessHtmlWebpackPluginList
const businessPageEntries = {};
const businessHtmlWebpackPluginList = [];
// 获取 业务项目/app/pages 目录下，所有入口文件（entry.xxx.js）
// 在框架仓库内自测时 cwd 正好就是框架目录，二者相同，跳过即可，
// 否则同一页面会注册两个 HtmlWebpackPlugin，产出重复 tpl
if (businessPagesDir !== elpisPagesDir) {
    const businessEntryFileList = path.resolve(businessPagesDir, "**/entry.*.js");
    glob.sync(businessEntryFileList).forEach((entryFile) => {
        handleFile(entryFile, businessPageEntries, businessHtmlWebpackPluginList)
    })
}

// 构造相关 webpack 处理的数据结构
function handleFile(file, entries = {}, htmlWebpackPluginList = []) {
    const entryName = path.basename(file, '.js');
    // 构造 entry
    entries[entryName] = file;
    // 构造最终渲染的页面文件
    htmlWebpackPluginList.push(
        // html-webpack-plugin 辅助注入打包后的bundle文件到tpl文件中
        new HtmlWebpackPlugin({
            // 产物（最终模板）输出路径
            filename: path.resolve(process.cwd(), './app/public/dist/', `${entryName}.tpl`),
            // 指定要使用的模板文件
            template: path.resolve(__dirname, '../../view/entry.tpl'),
            // 指定要注入的bundle文件
            chunks: [entryName],
        })
    )
}

// 加载业务方的 webpack 配置（约定位置：<项目根目录>/app/webpack.config.js）
let businessWebpackConfig = {};
const businessWebpackConfigPath = path.resolve(process.cwd(), 'app', 'webpack.config.js');
try {
    businessWebpackConfig = require(businessWebpackConfigPath);
} catch (e) {
    // 只有"文件本身不存在"才允许静默跳过；配置里有语法/依赖错误要暴露出来
    if (e.code === 'MODULE_NOT_FOUND' && String(e.message).includes(businessWebpackConfigPath)) {
        console.log('[elpis] 未找到业务方 webpack 配置（可选）:', businessWebpackConfigPath);
    } else {
        console.error('[elpis] 业务方 webpack 配置加载失败:', e);
        throw e;
    }
}

// 框架基础配置
const baseConfig = {
    // 入口配置：pageEntries 是 { 'entry.page1': '路径', 'entry.page2': '路径' }
    entry: Object.assign({}, elpisPageEntries, businessPageEntries),
    // 模块解析配置（决定了要加载解释哪些模块，以及用什么方式去解释 ）
    module: {
        rules: [
            {
                test: /\.vue$/,
                use: {
                    loader: require.resolve('vue-loader')
                }
            },
            {
                test: /\.js$/,
                include: [
                    // 只对业务代码进行babel编译, 加快打包速度
                    // 处理 elpis 目录
                    path.resolve(__dirname, '../../pages'),
                    // 处理 业务 目录
                    path.resolve(process.cwd(), './app/pages')
                ],
                // package.json 里声明了 "type": "commonjs"，webpack 会把 .js 当成 CommonJS 解析，
                // 这里强制用 auto 模式，才能正常解析 entry 里的 import/export
                type: 'javascript/auto',
                use: {
                    loader: require.resolve('babel-loader'),
                }
            },
            {
                // 匹配 .png / .jpg / .jpeg / .gif
                // 原来的 /\.{png,jpg,jpeg,gif}$/ 里 {…} 不是「或」，一个图片后缀都匹配不到
                test: /\.(png|jpe?g|gif)$/i,
                use: {
                    loader: require.resolve('url-loader'),
                    options: {
                        limit: 300,
                        esModule: false,
                    }
                }
            },
            {
                test: /\.css$/,
                use: [
                    require.resolve('style-loader'),
                    require.resolve('css-loader')
                ]
            },
            {
                test: /\.less$/,
                use: [
                    require.resolve('style-loader'),
                    require.resolve('css-loader'),
                    require.resolve('less-loader')
                ]
            },
            {
                test: /\.(eot|woff|woff2|ttf|svg|otf)$/,
                use: 'file-loader'
            }
        ]
    },
    // 产物输出路径
    // 开发与生产环境不一致，需要在各自环境中自行配置
    output: {
        // filename: 'js/[name]_[chunkhash:8].bundle.js',
        // path: path.join(process.cwd(), './app/public/dist/prod'),
        // publicPath: '/dist/prod',
        // crossOriginLoading: 'anonymous',
    },
    // 配置模块解析的具体行为（定义webpack 在打包时，如何找到并解析具体模块的路径）
    resolve: {
        extensions: ['.js', '.vue', '.less', '.css'],
        alias: (() => {
            const aliasMap = {};
            const blankModulePath = path.resolve(__dirname, '../libs/blank.js')

            // dashboard 路由拓展配置
            const businessDashboardRouterConfig
                = path.resolve(process.cwd(), './app/pages/dashboard/router.js');
            aliasMap['$businessDashboardRouterConfig'] = fs.existsSync(businessDashboardRouterConfig) ? businessDashboardRouterConfig : blankModulePath;

            // schema-view component 拓展配置
            const businessComponentConfig
                = path.resolve(process.cwd(), './app/pages/dashboard/complex-view/schema-view/components/component-config.js');
            aliasMap['$businessComponentConfig'] = fs.existsSync(businessComponentConfig) ? businessComponentConfig : blankModulePath;

            // schema-form 拓展配置
            const businessFormItemConfig
                = path.resolve(process.cwd(), './app/pages/widgets/schema-form/form-item-config.js');
            aliasMap['$businessFormItemConfig'] = fs.existsSync(businessFormItemConfig) ? businessFormItemConfig : blankModulePath;

            // schema-search-bar 拓展配置
            const businessSearchItemConfig
                = path.resolve(process.cwd(), './app/pages/widgets/schema-search-bar/search-item-config.js');
            aliasMap['$businessSearchItemConfig'] = fs.existsSync(businessSearchItemConfig) ? businessSearchItemConfig : blankModulePath;


            return {
                // '@': path.resolve(__dirname, '../../pages'),
                // '$weidgets': path.resolve(__dirname, '../../pages/weidgets'),
                // '$common': path.resolve(__dirname, '../../pages/common'),
                // '$store': path.resolve(__dirname, '../../pages/store'),
                '$elpisPages': path.resolve(__dirname, '../../pages'),
                '$elpisWeidgets': path.resolve(__dirname, '../../pages/widget'),
                // 小部件级别名：直接指向组件入口文件，import 时不用再写目录和文件名
                '$elpisWeidgetHeaderContainer': path.resolve(__dirname, '../../pages/widget/header-container/header-container.vue'),
                '$elpisWeidgetSchemaForm': path.resolve(__dirname, '../../pages/widget/schema-form/schema-form.vue'),
                '$elpisWeidgetSchemaSearchBar': path.resolve(__dirname, '../../pages/widget/schema-search-bar/schema-search-bar.vue'),
                '$elpisWeidgetSchemaTable': path.resolve(__dirname, '../../pages/widget/schema-table/schema-table.vue'),
                '$elpisWeidgetSiderContainer': path.resolve(__dirname, '../../pages/widget/sider-container/sider-container.vue'),

                '$elpisCommon': path.resolve(__dirname, '../../pages/common'),
                '$elpisUtils': path.resolve(__dirname, '../../pages/common/util.js'),
                '$elpisCurl': path.resolve(__dirname, '../../pages/common/curl.js'),
                '$elpisStore': path.resolve(__dirname, '../../pages/store'),

                'vue': require.resolve('vue'),
                '$elpisBoot': path.resolve(__dirname, '../../pages/boot.js'),

                '$businessDashboardRouterConfig': path.resolve(process.cwd(), './app/pages/dashboard/router.js'),
                ...aliasMap,
            }
        })()
    },
    // 配置插件
    plugins: [
        // 处理,vue文件, 这个插件是必须的
        new VueLoaderPlugin(),
        // 把第三方库暴露到 window content 下
        new webpack.ProvidePlugin({
            Vue: 'vue',
            axios: 'axios',
            _: 'lodash',
        }),
        // 定义全局常量
        new webpack.DefinePlugin({
            __VUE_OPTIONS_API__: true, // 支持 vue 解析 optionsApi
            __VUE_PROD_DEVTOOLS__: false, // 禁用 vue-devtools 调试工具
            __VUE_PROD_HYDRATION_MISMATCH_DETAILS__: false, // 禁用生产环境显示水合信息
        }),
        // 构造最终渲染的页面模板
        ...elpisHtmlWebpackPluginList,
        ...businessHtmlWebpackPluginList,
    ],

    // 配置优化(代码分割，模块合并，tree-shaking, 压缩等优化策略)
    optimization: {
        /**
         * 代码分割
         * 把 js 文件打包成多种类型
         * ventor : 第三方库, 基本不会改动
         * common : 业务组件代码的公共部分，改动较少
         * entry.{page} 不用页面 enrty 里的业务组件代码的差异部分，会经常改动
         * 目的： 把改动和频率不一样的js区分出来，以达到更好利用浏览器缓存的效果
         */
        splitChunks: {
            chunks: 'all', // 对同步和异步模块都进行分割
            maxAsyncRequests: 10, // 按需加载时的最大并行请求数
            maxInitialRequests: 10, // 入口点的最大并行请求数
            cacheGroups: {
                // 第三方库
                vendor: {
                    test: /[\\/]node_modules[\\/]/,
                    name: 'vendor',
                    priority: 20, // 优先级 数字越大优先级越高
                    enforce: true, // 强制生成
                    reuseExistingChunk: true, // 如果模块已经被打包过，则复用
                },
                // 公共模块
                common: {
                    test: /[\\/]common|widgets[\\/]/,
                    name: 'common',
                    minChunks: 2, // 最小引用次数, 被两处文件引用即被视为公共模块
                    minSize: 1, // 最小分割文件大小 （1 byte）
                    priority: 10, // 优先级
                    reuseExistingChunk: true, // 复用
                },
            }
        },
        // 将 webpack 运行时生产的代码打包到 runtime.js 中
        runtimeChunk: true,
    },
};

// 业务方配置最后合并，可覆盖/扩展框架默认配置（alias、plugins 等）
module.exports = merge.smart(baseConfig, businessWebpackConfig);