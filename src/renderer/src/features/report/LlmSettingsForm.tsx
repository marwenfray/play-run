import { useState } from 'react'
import type { LlmConfigView, LlmProviderId, LlmSettings } from '../../../../shared/types'
import { reportStore, useReport } from '../../stores'
import { field, quietButton } from '../run-config/styles'

export function LlmSettingsForm() {
  const config = useReport((s) => s.config)
  return config ? <Fields config={config} /> : null
}

function Fields({ config }: { config: LlmConfigView }) {
  const notice = useReport((s) => s.notice)
  const [enabled, setEnabled] = useState(config.enabled)
  const [provider, setProvider] = useState<LlmProviderId>(config.provider)
  const [model, setModel] = useState(config.model)
  const [baseUrl, setBaseUrl] = useState(config.baseUrl ?? '')
  // Kept here only until saved; the saved key never comes back.
  const [key, setKey] = useState('')
  const { saveConfig, testConnection } = reportStore.getState()

  const settings: LlmSettings = {
    enabled,
    provider,
    model: model.trim(),
    baseUrl: provider === 'openai' ? baseUrl.trim() : null
  }
  const save = async (apiKey: string | null | undefined = key.trim() || undefined) => {
    const saved = await saveConfig(settings, apiKey)
    if (saved) setKey('')
    return saved
  }
  const chooseProvider = (next: LlmProviderId) => {
    setProvider(next)
    setModel(next === config.provider ? config.model : next === 'anthropic' ? 'claude-opus-5-5' : '')
  }

  return (
    <form
      className="flex max-h-[60%] shrink-0 flex-col gap-2 overflow-auto border-t border-rule bg-panel px-4 py-3"
      aria-label="Explanation settings"
      onSubmit={(e) => {
        e.preventDefault()
        void save()
      }}
    >
      <label className="flex items-center gap-2">
        <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />
        Explain failures with a language model
      </label>
      <div className="flex flex-wrap items-end gap-2">
        <label className="flex flex-col gap-1">
          <span className="text-muted">Provider</span>
          <select
            aria-label="Provider"
            className={field}
            value={provider}
            onChange={(e) => chooseProvider(e.target.value as LlmProviderId)}
          >
            <option value="anthropic">Anthropic</option>
            <option value="openai">OpenAI-compatible (OpenAI, Ollama)</option>
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-muted">Model</span>
          <input
            className={`${field} w-52 font-mono`}
            maxLength={100}
            value={model}
            onChange={(e) => setModel(e.target.value)}
          />
        </label>
        {provider === 'openai' && (
          <label className="flex min-w-56 flex-1 flex-col gap-1">
            <span className="text-muted">Server URL</span>
            <input
              className={`${field} font-mono`}
              placeholder="http://localhost:11434/v1"
              value={baseUrl}
              onChange={(e) => setBaseUrl(e.target.value)}
            />
          </label>
        )}
      </div>
      <div className="flex flex-wrap items-end gap-2">
        <label className="flex flex-col gap-1">
          <span className="text-muted">
            API key{provider === 'openai' ? ' (if the server needs one)' : ''}
          </span>
          <input
            type="password"
            autoComplete="off"
            className={`${field} w-72`}
            placeholder={config.hasKey ? 'Key saved. Type to replace it.' : ''}
            disabled={!config.canStoreKey}
            value={key}
            onChange={(e) => setKey(e.target.value)}
          />
        </label>
        {config.hasKey && (
          <button type="button" className={quietButton} onClick={() => void save(null)}>
            Remove key
          </button>
        )}
      </div>
      <p className="text-muted">
        {config.canStoreKey
          ? 'The key is encrypted on this computer. Changing the provider or server removes it.'
          : 'This system cannot encrypt secrets, so a key cannot be saved.'}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <button type="submit" className={quietButton}>
          Save settings
        </button>
        <button
          type="button"
          className={quietButton}
          onClick={() => void save().then((saved) => (saved ? testConnection() : undefined))}
        >
          Save and test connection
        </button>
        <p className="text-pass" role="status">
          {notice}
        </p>
      </div>
    </form>
  )
}
