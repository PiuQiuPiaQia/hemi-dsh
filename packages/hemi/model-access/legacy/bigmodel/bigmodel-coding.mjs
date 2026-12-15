import { createProvider } from '@earendil-works/pi-ai';
import { anthropicMessagesApi } from '@earendil-works/pi-ai/api/anthropic-messages.lazy';
import { ZAI_CODING_CN_MODELS } from '@earendil-works/pi-ai/providers/zai-coding-cn.models';
import { bigModelCodingAuth } from './bigmodel-coding-auth.mjs';
import { createCodingTransport } from './bigmodel-coding-transport.mjs';

export function bigModelCodingProvider(credentials, { fetchImpl } = {}) {
  const baseUrl = 'https://open.bigmodel.cn/api/anthropic';
  const models = ['glm-5.3', 'glm-5.3-flash', 'GLM-5.4'].map(id => {
    const native = ZAI_CODING_CN_MODELS[id.toLowerCase()];
    return { ...native, id, provider: 'bigmodel', api: 'anthropic-messages', baseUrl,
      // ZCode 4.2.0's model rules give the non-Flash models a 500K context.
      contextWindow: id === 'glm-5.3-flash' ? native.contextWindow : 500_000,
      // Keep saved effort selections valid while mapping to the three server levels.
      ...(id === 'GLM-5.4' ? {
        maxTokens: 128_000,
        thinkingLevelMap: { ...native.thinkingLevelMap, medium: 'high', xhigh: 'max' },
      } : {}),
      // The quota is subscription based; API list prices are not billed here.
      cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
      compat: { supportsMidConvoEffort: false, supportsMidConvoSystemMessages: false, supportsMidConvoToolChanges: false, allowEmptySignature: true },
    };
  });
  const provider = createProvider({ id: 'bigmodel', name: 'GLM Coding Plan（BigModel）', baseUrl,
    auth: { oauth: bigModelCodingAuth({ fetchImpl }) }, models, api: anthropicMessagesApi(),
  });
  const transport = createCodingTransport(credentials);
  const thinkingBudgets = { low: 8000, high: 16000, max: 32000 };
  const requestOptions = (model, options) => {
    const isGlm54 = model.id.toLowerCase() === 'glm-5.4';
    let reasoning = options.reasoning;
    if (isGlm54 && reasoning === 'medium') reasoning = 'high';
    if (isGlm54 && reasoning === 'xhigh') reasoning = 'max';
    return {
      ...options, reasoning, maxRetries: 0,
      ...(isGlm54 ? { thinkingBudgets: { ...thinkingBudgets, xhigh: thinkingBudgets.max } } : {}),
      onPayload: async (body, requestModel) => {
        // GLM uses paired effort + budget fields on the Anthropic wire.
        if (body.thinking?.type === 'enabled') {
          const maxLevels = isGlm54 ? ['xhigh', 'max'] : ['high', 'xhigh', 'max'];
          let effort = 'high';
          if (['minimal', 'low'].includes(reasoning)) effort = 'low';
          if (maxLevels.includes(reasoning)) effort = 'max';
          const maxThinkingTokens = isGlm54 ? Math.max(0, body.max_tokens - 1024) : body.max_tokens - 1;
          body.thinking = { type: 'enabled', budget_tokens: Math.min(thinkingBudgets[effort], maxThinkingTokens) };
          body.output_config = { effort };
        } else if (body.thinking) delete body.thinking.display;
        return options.onPayload ? await options.onPayload(body, requestModel) : body;
      },
      fetch: transport.forRequest({ authKey: options.apiKey, sessionId: options.sessionId, fetchImpl: fetchImpl ?? options.fetch ?? ((...args) => globalThis.fetch(...args)) }),
    };
  };
  return { ...provider,
    stream: (model, context, options = {}) => provider.stream(model, context, requestOptions(model, options)),
    streamSimple: (model, context, options = {}) => provider.streamSimple(model, context, requestOptions(model, options)),
  };
}
