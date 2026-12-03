import type { ConfigService } from '../../../config/config.service';
import type { LlmProvider } from '../llm.interface';
import { OpenAiCompatibleProvider } from '../providers/openai-compatible';

type LlmProviderConstructor = new () => LlmProvider;

interface LlmModelConfig {
  provider?: string;
  use?: string | LlmProviderConstructor;
  baseURL?: string;
  model?: string;
  apiKey?: string;
}

interface LlmConfig {
  default?: string;
  models?: Record<string, LlmModelConfig>;
}

interface AiConfig {
  llm?: LlmConfig;
}

export function resolveLlmProvider(
  configService: ConfigService,
  modelName?: string,
): LlmProvider {
  const llm = (configService.get('ai') as AiConfig | undefined)?.llm;

  if (!llm?.models) {
    throw new Error('ai.llm.models is not configured');
  }

  const selected = modelName?.trim() || llm.default;

  if (!selected) {
    throw new Error('ai.llm.default is not configured');
  }

  const model = llm.models[selected];

  if (!model) {
    throw new Error(`Unknown LLM model: ${selected}`);
  }

  // 自定义 Provider 类：不需要 apiKey / baseURL / model，直接实例化。
  if (typeof model.use === 'function') {
    return new model.use();
  }

  const apiKey =
    typeof model.apiKey === 'string' ? model.apiKey.trim() : '';

  if (!apiKey || apiKey === 'xxxx') {
    throw new Error(
      `ai.llm.models.${selected}.apiKey is missing or still a placeholder`,
    );
  }

  const baseURL = typeof model.baseURL === 'string' ? model.baseURL.trim() : '';
  const providerModel =
    typeof model.model === 'string' ? model.model.trim() : '';

  if (!baseURL || !providerModel) {
    throw new Error(`ai.llm.models.${selected} requires baseURL and model`);
  }

  const providerType = model.provider ?? model.use;

  switch (providerType) {
    case 'openai-compatible':
      return new OpenAiCompatibleProvider({
        baseURL,
        apiKey,
        model: providerModel,
      });
    default:
      throw new Error(
        `Unsupported LLM provider for ${selected}: ${String(providerType)}`,
      );
  }
}
