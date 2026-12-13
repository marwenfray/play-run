import { describe, expect, it } from 'vitest'
import { MODEL_PRESETS, presetById } from '../../src/shared/model-presets'
import { llmSettingsSchema, modelInputSchema } from '../../src/shared/schemas'

const input = {
  id: null,
  name: 'DeepSeek',
  preset: 'deepseek',
  provider: 'openai' as const,
  model: 'deepseek-flash',
  baseUrl: 'https://api.deepseek.com/v1'
}

describe('MODEL_PRESETS', () => {
  it('has unique ids and the agreed providers', () => {
    const ids = MODEL_PRESETS.map((p) => p.id)
    expect(new Set(ids).size).toBe(ids.length)
    expect(ids).toEqual([
      'anthropic',
      'openai',
      'deepseek',
      'gemini',
      'mistral',
      'groq',
      'openrouter',
      'ollama',
      'lmstudio',
      'custom'
    ])
  })

  it('gives every preset a server URL that the settings schema accepts', () => {
    for (const p of MODEL_PRESETS.filter((p) => p.id !== 'custom')) {
      const parsed = llmSettingsSchema.safeParse({ provider: p.provider, model: 'm', baseUrl: p.baseUrl })
      expect(parsed.success, p.id).toBe(true)
    }
  })

  it('needs no key for local servers', () => {
    expect(presetById('ollama')?.key).toBe('none')
    expect(presetById('lmstudio')?.key).toBe('none')
    expect(presetById('custom')?.key).toBe('optional')
    expect(presetById('deepseek')?.key).toBe('required')
  })

  it('returns undefined for an unknown preset', () => {
    expect(presetById('nope')).toBeUndefined()
  })
})

describe('modelInputSchema', () => {
  it('accepts a valid model', () => {
    expect(modelInputSchema.safeParse(input).success).toBe(true)
  })

  it('rejects empty names and names over 60 characters', () => {
    expect(modelInputSchema.safeParse({ ...input, name: '  ' }).success).toBe(false)
    expect(modelInputSchema.safeParse({ ...input, name: 'x'.repeat(61) }).success).toBe(false)
  })

  it('rejects an unknown preset id', () => {
    expect(modelInputSchema.safeParse({ ...input, preset: 'nope' }).success).toBe(false)
  })

  it('rejects a baseUrl for anthropic and requires one for openai', () => {
    const anthropic = { ...input, preset: 'anthropic', provider: 'anthropic' as const }
    expect(modelInputSchema.safeParse(anthropic).success).toBe(false)
    expect(modelInputSchema.safeParse({ ...anthropic, baseUrl: null }).success).toBe(true)
    expect(modelInputSchema.safeParse({ ...input, baseUrl: null }).success).toBe(false)
  })

  it('rejects an id that is not a UUID', () => {
    expect(modelInputSchema.safeParse({ ...input, id: '../x' }).success).toBe(false)
  })
})
