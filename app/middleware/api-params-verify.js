/**
 * API 参数校验中间件
 * @param {*} app 
 */

const Ajv = require('ajv');
const ajv = new Ajv();

// 需要脱敏的字段名（大小写不敏感，按 key 精确匹配）
// 登录接口的 password、签名头的 s_sign、Cookie 里的 JWT 都在这里被抹掉
const SENSITIVE_KEYS = new Set([
    'password',
    'token',
    'authorization',
    'cookie',
    'set-cookie',
    's_sign',
    'secret',
    'accesstoken',
    'refreshtoken',
    'idtoken',
]);

const REDACTED = '[REDACTED]';

/**
 * 生成用于打印的脱敏副本
 *
 * 必须返回新对象，绝对不能原地改写入参：
 * 一旦把 ctx.request.body.password 改成 [REDACTED]，
 * 后面的 controller 就再也拿不到真实密码，登录会永远失败。
 *
 * @param {*} value 原始值
 * @param {WeakSet} seen 已访问对象，处理循环引用
 * @returns {*} 脱敏后的副本
 */
function sanitize(value, seen = new WeakSet()) {
    if (value === null || typeof value !== 'object') {
        return value;
    }

    if (seen.has(value)) {
        return '[Circular]';
    }
    seen.add(value);

    if (Array.isArray(value)) {
        return value.map((item) => sanitize(item, seen));
    }

    const output = {};
    Object.keys(value).forEach((key) => {
        output[key] = SENSITIVE_KEYS.has(String(key).toLowerCase())
            ? REDACTED
            : sanitize(value[key], seen);
    });

    return output;
}

/**
 * 只保留可以安全打印的 Ajv 错误字段
 *
 * Ajv 的原始 error 对象里带有 schemaPath，开启 verbose 时还会带 data，
 * 那个 data 就是整个请求体（含明文密码），所以不能原样打印。
 *
 * @param {Array} errors validate.errors
 * @returns {Array|undefined} 精简后的错误列表
 */
function sanitizeAjvErrors(errors) {
    if (!Array.isArray(errors)) {
        return undefined;
    }
    return errors.map(({ instancePath, keyword, message, params }) => ({
        instancePath,
        keyword,
        message,
        params,
    }));
}

module.exports = (app) => {

    // ajv@6 内置的是 draft-07，写成 2020-12 会报 no schema with key or ref
    const $schema = 'http://json-schema.org/draft-07/schema#';

    return async function apiParamsVerify(ctx, next) {
        
        // 只对 API 做参数校验
        if (ctx.path.indexOf('/api') < 0) {
            return await next();
        }

        const { body, query, headers } = ctx.request; 
        const { params, path, method } = ctx;

        // 打印脱敏副本，原始 body / headers 保持不动
        app.logger.info(
            `[API ${method} ${path}] 参数校验开始`,
            sanitize({ body, query, params, headers }),
        );

        const schema = app.routerSchema[path]?.[method.toLowerCase()];

        if (!schema) {
            return await next();
        }

        let valid = true;

        // ajv 校验
        let validate;

        // 校验 headers
        if (valid && headers && schema.headers) {
            schema.headers.$schema = $schema;
            validate = ajv.compile(schema.headers);
            valid = validate(headers);
        }

        // 校验 body
        if (valid && body && schema.body) {
            schema.body.$schema = $schema;
            validate = ajv.compile(schema.body);
            valid = validate(body);
        }

        // 校验 query
        if (valid && query && schema.query) {
            schema.query.$schema = $schema;
            validate = ajv.compile(schema.query);
            valid = validate(query);
        }

        // 校验 params
        if (valid && params && schema.params) {
            schema.params.$schema = $schema;
            validate = ajv.compile(schema.params);
            valid = validate(params);
        }

        if (!valid) {
            // 把具体是哪一项校验失败打到日志里，否则前端只看到 442，很难定位；
            // 但只打印定位所需的字段，不打印带 data（原始请求体）的 errors
            app.logger.error(
                `[API ${method} ${path}] 参数校验失败`,
                sanitizeAjvErrors(validate && validate.errors),
            );

            ctx.status = 200;
            // 被拒绝的接口响应不应该被缓存（登录接口的 442 也走这里）
            ctx.set('Cache-Control', 'no-store');
            ctx.body = {
                success: false,
                message: '参数校验失败',
                code: 442,
            }
            return;
        }

        
        await next();
    }

}
