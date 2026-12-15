/** GLM Coding Plan model resolution: shipped ids keep their capabilities, new ids take the protocol reasoning fallback. */
import { describe, expect, it } from 'vitest'
import { getSupportedThinkingLevels } from '@earendil-works/pi-ai'
import type { CredentialStore, Provider } from '@earendil-works/pi-ai'
import { bigModelCodingProvider } from '#bigmodel-protocol'
import { BIGMODEL_PROVIDER, bigModelCatalog } from '../src/bigmodel/index.ts'
import { PROTOCOL_REASONING_DEFAULTS } from '../src/protocol-reasoning.ts'

/** A store no resolution reads: model resolution never touches credentials. */
const UNUSED_STORE: CredentialStore = {
  read: async () => undefined,
  list: async () => [],
  modify: async (_provider, update) => update(undefined),
  delete: async () => {},
}

/** The models the Coding Plan provider ships. */
const shipped = (): ReturnType<Provider['getModels']> => bigModelCodingProvider(UNUSED_STORE).getModels()

describe('bigModelCatalog', () => {
  it('publishes every shipped model with its own levels while nothing is selected', () => {
    const catalog = bigModelCatalog(shipped(), undefined, undefined, PROTOCOL_REASONING_DEFAULTS)
    expect(catalog.models.map(model => [model.id, getSupportedThinkingLevels(model)])).toEqual([
      ['glm-5.3', ['low', 'high', 'max']],
      ['glm-5.3-flash', ['low', 'high', 'max']],
      ['GLM-5.4', ['low', 'medium', 'high', 'xhigh', 'max']],
    ])
    expect(catalog.models.map(model => model.contextWindow)).toEqual([500_000, 1_000_000, 500_000])
    expect([...catalog.configuredReasoningEfforts]).toEqual([['GLM-5.4', 'high']])
  })

  it('preserves saved GLM-5.4 spellings and applies model overrides', () => {
    const catalog = bigModelCatalog(shipped(), ['glm-5.4'],
      { 'glm-5.4': { input: ['text'] } }, PROTOCOL_REASONING_DEFAULTS)
    expect(catalog.models[0]).toMatchObject({ id: 'glm-5.4', input: ['text'], contextWindow: 500_000 })
    expect(getSupportedThinkingLevels(catalog.models[0]!)).toEqual(['low', 'medium', 'high', 'xhigh', 'max'])
    expect(catalog.configuredReasoningEfforts.get('glm-5.4')).toBe('high')
  })

  it('gives a service-advertised id the Anthropic protocol fallback beside a shipped sibling', () => {
    const catalog = bigModelCatalog(shipped(), ['glm-5.3-flash', 'GLM-next'],
      { 'GLM-next': { input: ['text', 'image'] } }, PROTOCOL_REASONING_DEFAULTS)
    const [sibling, discovered] = catalog.models
    expect(getSupportedThinkingLevels(sibling!)).toEqual(['low', 'high', 'max'])
    expect(discovered).toMatchObject({
      id: 'GLM-next', api: 'anthropic-messages', provider: BIGMODEL_PROVIDER, reasoning: true,
      baseUrl: 'https://open.bigmodel.cn/api/anthropic', input: ['text', 'image'],
      compat: { forceAdaptiveThinking: true },
    })
    expect(getSupportedThinkingLevels(discovered!)).toEqual(['low', 'medium', 'high', 'xhigh', 'max'])
    expect([...catalog.configuredReasoningEfforts]).toEqual([['GLM-next', 'high']])
  })

  it('reads the configured reasoning defaults instead of the built-in protocol table', () => {
    const catalog = bigModelCatalog(shipped(), ['GLM-next'], undefined, {
      'anthropic-messages': { efforts: { low: 'low', max: 'max' }, defaultEffort: 'max' },
    })
    const [discovered] = catalog.models
    expect(getSupportedThinkingLevels(discovered!)).toEqual(['low', 'max'])
    expect([...catalog.configuredReasoningEfforts]).toEqual([['GLM-next', 'max']])
  })
})
