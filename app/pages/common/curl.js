/**
 * 前端封装的 curl 请求
 * @param {object} options 请求参数
 * 
 */
import axios from 'axios';
import { ElMessage } from 'element-plus';

// 登录页路径（含尾斜杠）：在登录页上不再重复跳登录，否则会自己跳自己
const LOGIN_PATHS = ['/view/login', '/view/login/'];

function isLoginPage() {
    if (typeof window === 'undefined') {
        return false;
    }
    return LOGIN_PATHS.includes(window.location.pathname);
}

/**
 * 登录态失效时带当前地址跳登录页，登录后能回到原处
 */
function redirectToLogin() {
    if (typeof window === 'undefined') {
        return;
    }

    const { pathname, search } = window.location;
    const current = `${pathname}${search}`;

    if (isLoginPage()) {
        return;
    }

    window.location.replace(`/view/login?redirect=${encodeURIComponent(current)}`);
}

const curl = ({
    url, // 请求地址
    method = 'POST', // 请求方法
    headers = {}, // 请求头
    query = {}, // url query
    data = {}, // post body
    responseType = 'json', // 响应类型
    timeout = 60000, // 超时时间
    errorMessage = '网络异常，请稍后重试', // 错误信息
    skipAuthRedirect = false, // 收到 401 时是否跳过全局跳登录（登录接口自己用）
}) => {

    // 页面模板里通过 CDN 引入了 js-md5，暴露为全局 window.md5
    // 这里不能使用 CommonJS 的 md5 包：那个包依赖 Node 的 crypto，浏览器构建没有 polyfill
    const md5 = typeof window !== 'undefined' ? window.md5 : null;

    if (typeof md5 !== 'function') {
        ElMessage.error('md5 未加载，无法生成接口签名');
        return Promise.resolve({
            success: false,
            code: 1001,
            message: 'md5 未加载',
        });
    }

    // 接口签名处理 
    // TODO: signKey 从配置文件中读取
    const signKey = 'klx05hb3n1c9ujp8uhxbs2ikkiowp212'
    const st = Date.now()

    const dtoHeaders = {
        ...headers,
        s_t: st,
        s_sign: md5(`${signKey}_${st}`),
    }

    if( url.indexOf('/api/project') > -1 && window.project_key ) {
        dtoHeaders.project_key = window.project_key;
    }

    // 构造请求参数（转换为axios参数）
    const ajaxSettings = {
        url,
        method,
        params: query,
        data,
        responseType,
        timeout,
        headers: dtoHeaders,
        // 登录态存在 HttpOnly Cookie 里，跨源请求也必须带上
        withCredentials: true,
    }

    return axios.request(ajaxSettings).then( (res) => {
        const resData = res.data || {}

        // 后端API返回格式
        const { success } = resData;

        // 请求失败
        if( !success ) {
            const { message, code } = resData;

            // 未登录 / 登录过期：跳登录页（登录页自身的 401 只提示）
            if( code === 401 ) {
                ElMessage.error(message || '登录已过期，请重新登录');

                if( !skipAuthRedirect ) {
                    redirectToLogin();
                }
            }else if( code === 40101 ) {
                // 账号或密码错误：只提示服务端文案，不做跳转
                ElMessage.error(message || '邮箱或密码错误');
            }else if( code === 442 ) {
                ElMessage.error('请求参数异常');
            }else if( code === 445 ) {
                ElMessage.error('请求不合法');
            }else if( code === 446 ) {
                ElMessage.error('缺少项目必要参数');
            }else if( code === 50000 ) {
                ElMessage.error(message);
            }else {
                ElMessage.error(errorMessage);
            }

            console.error(message);
            
            return Promise.resolve({
                success,
                code,
                message
            })
        }

        // 请求成功
        const { data, metadata } = resData;

        return Promise.resolve({
            success,
            data,
            metadata
        });

    }).catch( (err) => {
        const { message } = err || {}

        if( typeof message === 'string' && message.match(/timeout/i) ) {
            ElMessage.error('请求超时');
            return Promise.resolve({
                code: 1000,
                message: '请求超时'
            })
        } 

        // 网络错误 / 4xx / 5xx：服务端没返回约定的 JSON，也要让用户看到提示，
        // 否则退出登录这类操作失败时页面毫无反应
        ElMessage.error(errorMessage);

        return Promise.resolve(err)

    })
}

export default curl;
