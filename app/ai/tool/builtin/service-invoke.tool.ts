import { ModulesContainer } from '@nestjs/core';
import type { ModuleRef } from '@nestjs/core';
import type { BuiltinToolFactory, ToolDefinition } from '../tool.interface';

interface ServiceInvokeInput {
  service: string;
  method: string;
  args: unknown[];
}

function readInput(input: unknown): ServiceInvokeInput {
  if (!input || typeof input !== 'object') {
    throw new Error('service-invoke: input must be an object');
  }

  const { service, method, args } = input as Record<string, unknown>;

  if (typeof service !== 'string' || !service.trim()) {
    throw new Error('service-invoke: service is required');
  }

  if (typeof method !== 'string' || !method.trim()) {
    throw new Error('service-invoke: method is required');
  }

  if (args !== undefined && !Array.isArray(args)) {
    throw new Error('service-invoke: args must be an array');
  }

  return {
    service: service.trim(),
    method: method.trim(),
    args: (args as unknown[] | undefined) ?? [],
  };
}

/**
 * 按名字找 Nest 已注册的 Service
 *
 * 1. 先按 provider token 取（字符串 token 直接命中）
 * 2. 取不到再看容器里每个 provider 的类名（类 provider 的 token 是构造函数本身）
 */
function resolveService(moduleRef: ModuleRef, serviceName: string): unknown {
  try {
    return moduleRef.get(serviceName, { strict: false });
  } catch {
    // 字符串 token 未命中，退回按类名找
  }

  const modulesContainer = moduleRef.get(ModulesContainer, {
    strict: false,
  });

  for (const moduleRefItem of modulesContainer.values()) {
    for (const [token, wrapper] of moduleRefItem.providers) {
      if (typeof token !== 'function' || token.name !== serviceName) {
        continue;
      }

      if (!wrapper.instance) {
        throw new Error(
          `service-invoke: service is not instantiated: ${serviceName}`,
        );
      }

      return wrapper.instance;
    }
  }

  throw new Error(`service-invoke: service not registered: ${serviceName}`);
}

const serviceInvokeTool: BuiltinToolFactory = (deps) => ({
  name: 'service-invoke',
  description: '按类名调用 Nest 已注册 Service 的公开方法。',
  inputSchema: {
    type: 'object',
    properties: {
      service: {
        type: 'string',
        description: 'Nest 已注册 provider 的类名',
      },
      method: {
        type: 'string',
        description: '要调用的方法名',
      },
      args: {
        type: 'array',
        items: {},
        description: '按位置传入的参数数组',
      },
    },
    required: ['service', 'method'],
  },
  source: 'builtin',
  async execute(input: unknown): Promise<unknown> {
    const { service, method, args } = readInput(input);
    const target = resolveService(deps.moduleRef, service);
    const handler = Reflect.get(target as object, method);

    if (typeof handler !== 'function') {
      throw new Error(
        `service-invoke: method not found: ${service}.${method}`,
      );
    }

    return Reflect.apply(handler, target, args);
  },
});

export default serviceInvokeTool;
