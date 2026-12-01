/**
 * 数据库扩展（PostgreSQL）
 *
 * 通过 extend 加载器挂载为 **app.database**（不是 app.extend.database）。
 * 框架加载顺序：config → extend，所以这里可以直接读 app.config.db。
 *
 * 两个容易踩的点：
 *   1. extend 按文件名顺序加载，database 排在 logger 之前，启动阶段 app.logger
 *      还不存在。所有启动日志统一延后到 setImmediate 里打，并保留 console 兜底。
 *   2. 连接串里带密码，任何日志都只能出现 host / port / database 和错误 message，
 *      不能出现 connectionString 本身。
 *
 * @param {object} app Koa 实例
 * @returns {{
 *   pool: import('pg').Pool,
 *   query: Function,
 *   getClient: Function,
 *   healthCheck: Function,
 *   close: Function,
 * }}
 */

const { Pool } = require('pg');

// 连接池默认参数。
// config/config.default.js 里有一份同名默认值，但 config loader 用的是浅合并
// （Object.assign），各环境配置里的 db 会整体覆盖掉默认 db，所以这里必须再兜一次。
const DEFAULT_POOL_OPTIONS = {
    max: 10,
    connectionTimeoutMillis: 5000,
    idleTimeoutMillis: 10000,
};

const REDACTED_URL = 'postgres://***@';

// 把连接串里的账号密码抹掉，防止异常 message 里带出 connectionString
function maskSecrets(text) {
    return String(text).replace(/postgres(?:ql)?:\/\/[^\s@/]+@/gi, REDACTED_URL);
}

/**
 * 把异常整理成一行可读文本，用于日志
 *
 * pg 连接失败时抛的是 AggregateError，message 往往是空字符串，
 * 真正的信息在 code（ECONNREFUSED 等）里，所以要把两者都取出来。
 * 最后统一过一遍脱敏，避免异常 message 里带出连接串。
 *
 * @param {*} err 异常对象
 * @returns {string} 可安全打印的错误描述
 */
function describeError(err) {
    if (!err) {
        return 'unknown error';
    }

    const parts = [];
    if (err.code) {
        parts.push(err.code);
    }
    if (err.message) {
        parts.push(err.message);
    }

    if (!parts.length && Array.isArray(err.errors)) {
        err.errors.forEach((item) => {
            if (item && (item.code || item.message)) {
                parts.push(item.code || item.message);
            }
        });
    }

    return maskSecrets(parts.join(' ') || err.name || 'unknown error');
}

// 只从连接串里取 host / port / database，用于日志
function parseTarget(connectionString) {
    try {
        const url = new URL(connectionString);
        return {
            host: url.hostname || '',
            port: url.port || '5432',
            database: decodeURIComponent(url.pathname || '').replace(/^\//, '') || '',
        };
    } catch (e) {
        // 连接串本身不合法也不能把原文打出来
        return { host: '', port: '', database: '' };
    }
}

module.exports = (app) => {
    const dbConfig = (app.config && app.config.db) || {};
    const rawConnectionString = dbConfig.connectionString;
    const connectionString = typeof rawConnectionString === 'string' ? rawConnectionString.trim() : '';
    const isLocal = !!(app.env && app.env.isLocal());

    // 加载阶段 app.logger 可能还没挂载，这里延迟到调用时再取
    function log(level, ...args) {
        const logger = app.logger;
        if (logger && typeof logger[level] === 'function') {
            logger[level](...args);
            return;
        }
        const fallback = level === 'error' ? console.error : console.log;
        fallback(...args);
    }

    // 缺少连接串：非 local 直接阻止启动，local 只提示（方便先看页面，登录时再报 50000）
    if (!connectionString) {
        const message = isLocal
            ? '缺少数据库连接串：请在 config/config.local.js 里配置 db.connectionString'
            : '缺少数据库连接串：请通过 POSTGRES_URL / PRISMA_DATABASE_URL / DATABASE_URL 环境变量注入';

        if (!isLocal) {
            throw new Error(`[database] ${message}`);
        }

        setImmediate(() => log('error', `[database] ${message}`));

        const fail = async () => {
            throw new Error(`[database] 数据库未初始化，${message}`);
        };

        return {
            enabled: false,
            pool: null,
            query: fail,
            getClient: fail,
            healthCheck: async () => false,
            close: async () => {},
        };
    }

    const poolOptions = Object.assign(
        {},
        DEFAULT_POOL_OPTIONS,
        dbConfig.pool || {},
        { connectionString },
    );

    const pool = new Pool(poolOptions);

    // 空闲连接被数据库断开时 pg 会 emit('error')，不监听会直接让进程退出
    pool.on('error', (err) => {
        log('error', `[database] 连接池空闲连接异常：${describeError(err)}`);
    });

    const target = parseTarget(connectionString);
    const targetText = `host=${target.host} port=${target.port} database=${target.database}`;

    async function query(text, params) {
        return pool.query(text, params);
    }

    async function getClient() {
        return pool.connect();
    }

    async function healthCheck() {
        try {
            await pool.query('select 1');
            return true;
        } catch (err) {
            log('error', `[database] 健康检查失败（${targetText}）：${describeError(err)}`);
            return false;
        }
    }

    async function close() {
        await pool.end();
    }

    // 启动自检：延后到 extend 全部加载完再跑，这样 app.logger 一定可用。
    // 失败只记日志不退出，避免数据库短暂不可用时把整个服务带崩。
    setImmediate(async () => {
        try {
            await pool.query('select 1');
            log('info', `[database] 数据库连接成功（${targetText}）`);
        } catch (err) {
            log('error', `[database] 数据库连接失败（${targetText}）：${describeError(err)}`);
        }
    });

    return {
        enabled: true,
        pool,
        query,
        getClient,
        healthCheck,
        close,
    };
};
