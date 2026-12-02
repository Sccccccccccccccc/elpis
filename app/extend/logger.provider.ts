import { Injectable, type OnModuleDestroy } from '@nestjs/common';
import * as log4js from 'log4js';

/**
 * 日志扩展
 *
 * 对照 1.0 的 app/extend/logger.js：那边把 console 或 log4js 实例挂到
 * app.logger；这里改成 Nest provider，业务代码通过构造函数注入后使用
 * this.logger.info(...) / this.logger.error(...)。
 *
 * local 环境直接打控制台，其它环境按 1.0 的配置落盘到 ./logs/application.log。
 */

type Logger = Console | log4js.Logger;

type LogLevel = 'info' | 'error' | 'warn' | 'debug' | 'trace';

@Injectable()
export class LoggerProvider implements OnModuleDestroy {
    readonly isLocal: boolean;

    private readonly logger: Logger;

    constructor() {
        // 与 elpis-core/env.js 的 app.env.isLocal() 保持一致；
        // 新启动脚本用 _ENV，旧脚本仍兼容 NODE_ENV
        const envName = process.env._ENV ?? process.env.NODE_ENV;
        this.isLocal = envName === 'local';

        if (this.isLocal) {
            // 打印在控制台
            this.logger = console;
        } else {
            // 把日志输出并落地到磁盘（日志落盘）
            log4js.configure({
                appenders: {
                    console: { type: 'console' },
                    // 日志文件切分
                    dateFile: {
                        type: 'dateFile',
                        filename: './logs/application.log',
                        pattern: '.yyyy-MM-dd',
                        alwaysIncludePattern: true,
                    },
                },
                categories: {
                    default: {
                        appenders: ['console', 'dateFile'],
                        level: 'trace',
                    },
                },
            });

            this.logger = log4js.getLogger();
        }
    }

    info(...args: unknown[]): void {
        this.write('info', args);
    }

    error(...args: unknown[]): void {
        this.write('error', args);
    }

    warn(...args: unknown[]): void {
        this.write('warn', args);
    }

    debug(...args: unknown[]): void {
        this.write('debug', args);
    }

    trace(...args: unknown[]): void {
        this.write('trace', args);
    }

    // Console 和 log4js.Logger 的签名不完全一致，统一收敛成 rest 参数再转发
    private write(level: LogLevel, args: unknown[]): void {
        const method = this.logger[level] as (...params: unknown[]) => void;
        // log4js 的日志方法内部依赖 this.log，不能把方法摘出来直接调用
        method.apply(this.logger, args);
    }

    async onModuleDestroy(): Promise<void> {
        if (this.isLocal) {
            return;
        }

        // 关闭 log4js appender，避免应用退出后仍有文件句柄 / 定时器残留
        await new Promise<void>((resolve) => {
            log4js.shutdown(() => resolve());
        });
    }
}
