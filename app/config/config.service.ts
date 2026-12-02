import { Inject, Injectable } from '@nestjs/common';
import { createRequire } from 'module';
import * as path from 'path';
import { BOOTSTRAP_OPTIONS, type BootstrapOptions } from './bootstrap-options';

const runtimeRequire = createRequire(__filename);

type Config = Record<string, unknown>;

function mergeDeep(target: Config, source: Config): Config {
  for (const key of Object.keys(source)) {
    const sourceValue = source[key];
    const targetValue = target[key];

    if (
      sourceValue &&
      typeof sourceValue === 'object' &&
      !Array.isArray(sourceValue) &&
      targetValue &&
      typeof targetValue === 'object' &&
      !Array.isArray(targetValue)
    ) {
      mergeDeep(targetValue as Config, sourceValue as Config);
      continue;
    }

    target[key] = sourceValue;
  }

  return target;
}

/**
 * 配置服务
 *
 * 对照 1.0 的 elpis-core/loader/config.js + env.js：
 *   框架 config.default.js ← 业务 config.default.js ← 环境覆盖 ← serverStart options
 * 环境覆盖按 _ENV（兼容 NODE_ENV）选 config.local.js / config.beta.js / config.prod.js。
 */
@Injectable()
export class ConfigService {
  private readonly config: Config;
  private readonly bootstrapOptions: BootstrapOptions;

  constructor(@Inject(BOOTSTRAP_OPTIONS) options: BootstrapOptions) {
    this.bootstrapOptions = options;
    this.config = this.mergeConfig(options);
  }

  /**
   * serverStart 传进来的启动参数（对照 1.0 的 app.options）
   *
   * View 渲染需要把启动参数原样序列化给前端，所以单独留一份；
   * 其它配置仍统一走 get()。
   */
  getBootstrapOptions(): BootstrapOptions {
    return this.bootstrapOptions;
  }

  get(key: string): unknown {
    if (Object.prototype.hasOwnProperty.call(this.config, key)) {
      return this.config[key];
    }

    const parts = key.split('.');
    let value: unknown = this.config;
    for (const part of parts) {
      if (value === null || value === undefined || typeof value !== 'object') {
        return undefined;
      }
      value = (value as Record<string, unknown>)[part];
    }
    return value;
  }

  isLocal(): boolean {
    return this.currentEnv() === 'local';
  }

  isBeta(): boolean {
    return this.currentEnv() === 'beta';
  }

  isProduction(): boolean {
    return this.currentEnv() === 'production';
  }

  /** 环境名：新启动脚本用 _ENV，旧脚本仍兼容 NODE_ENV */
  private currentEnv(): string | undefined {
    return process.env._ENV ?? process.env.NODE_ENV;
  }

  private mergeConfig(options: BootstrapOptions): Config {
    // 框架自带的默认配置：编译后从 dist/config 回到包根目录的 config/
    const frameworkConfigPath = path.resolve(__dirname, '..', '..', 'config');
    // 业务配置以启动进程的工作目录为准（对应 1.0 的 app.baseDir = process.cwd()）
    const businessConfigPath = path.resolve(process.cwd(), 'config');
    const merged: Config = {};

    mergeDeep(
      merged,
      runtimeRequire(path.resolve(frameworkConfigPath, 'config.default.js')) as Config,
    );

    try {
      mergeDeep(
        merged,
        runtimeRequire(path.resolve(businessConfigPath, 'config.default.js')) as Config,
      );
    } catch {
      console.log('[config] 业务 config.default.js 不存在，跳过');
    }

    let envConfig: Config = {};
    try {
      if (this.isLocal()) {
        envConfig = runtimeRequire(
          path.resolve(businessConfigPath, 'config.local.js'),
        ) as Config;
      } else if (this.isBeta()) {
        envConfig = runtimeRequire(
          path.resolve(businessConfigPath, 'config.beta.js'),
        ) as Config;
      } else if (this.isProduction()) {
        envConfig = runtimeRequire(
          path.resolve(businessConfigPath, 'config.prod.js'),
        ) as Config;
      }
    } catch {
      console.log('[config] 环境配置文件不存在，跳过');
    }

    mergeDeep(merged, envConfig);

    // serverStart 的 options 优先级最高，只覆盖 1.0 约定的 name / homePage
    if (options.name !== undefined) {
      merged.name = options.name;
    }
    if (options.homePage !== undefined) {
      merged.homePage = options.homePage;
    }

    return merged;
  }
}
