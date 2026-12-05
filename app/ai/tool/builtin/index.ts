import type { BuiltinToolFactory } from '../tool.interface';
import serviceInvokeTool from './service-invoke.tool';

/** 内置工具：顺序即注册表顺序与启动日志顺序 */
export const builtinTools: BuiltinToolFactory[] = [serviceInvokeTool];
