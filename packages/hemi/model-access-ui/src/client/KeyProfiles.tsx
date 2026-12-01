import { useEffect, useRef, useState } from 'react'
import { Button, IconSettingsOutlineRegular, Input, Tooltip } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { KeyDirectory, KeyProfile, KeyProfileInput, ModelOptions } from '@deepseek-ai/dsh-hemi-model-access/types'
import { ModelPicker } from './ModelPicker.tsx'
import { ProviderCardContent } from './ProviderCardContent.tsx'
import { ModelOptionsEditor } from './ModelOptionsEditor.tsx'
import type { ModelAccessActions, ModelTest } from './types.ts'
import type { NS } from './copy.ts'
import css from './page.module.css'

type Props = PropsLocale<typeof NS> & { actions: ModelAccessActions; test: ModelTest }

/**
 * Provider presets fill the editor's name and endpoint; the optional fourth value is a
 * fixed key the gateway accepts out of the box (Ollama, Magpie), never a user secret.
 */
const PRESETS: readonly (readonly [id: string, label: string, baseUrl: string, key?: string])[] = [
  ['deepseek', 'DeepSeek', 'https://api.deepseek.com/v1'],
  ['qwen', '通义千问', 'https://dashscope.aliyuncs.com/compatible-mode/v1'],
  ['kimi', 'Kimi', 'https://api.moonshot.cn/v1'],
  ['zhipu', '智谱 GLM', 'https://open.bigmodel.cn/api/paas/v4'],
  ['openai', 'OpenAI', 'https://api.openai.com/v1'],
  ['openrouter', 'OpenRouter', 'https://openrouter.ai/api/v1'],
  ['ollama', 'Ollama', 'http://127.0.0.1:11434/v1', 'ollama'],
  ['magpie', 'Magpie', 'http://127.0.0.1:3425/v1', 'magpie'],
]

/** Quiet period after the last draft change before the editor reads the provider model list. */
const AUTO_READ_DEBOUNCE_MS = 600

/** Whether the endpoint is complete enough for a model read; partially typed values stay inert. */
function readableEndpoint(endpoint: string): boolean {
  try {
    const url = new URL(endpoint)
    return url.protocol === 'http:' || url.protocol === 'https:'
  } catch {
    // A partially typed endpoint is not a URL yet, so it cannot address a read.
    return false
  }
}

/**
 * Existing connections and an explicit editor; provider presets never inject model IDs.
 * @param props - Connection actions and copy; openNewApi adds the guided entry when supplied.
 * importRevision refreshes the list after imports; omission keeps mount-only loading.
 * @returns the API connection list or its editor.
 */
export function KeyProfiles({ actions, test, t, openNewApi, importRevision = 0 }: Props & {
  openNewApi?: () => void
  importRevision?: number
}) {
  const [directory, setDirectory] = useState<KeyDirectory | null>(null)
  const [editing, setEditing] = useState<KeyProfile | 'new' | null>(null)
  const [failed, setFailed] = useState(false)
  const [busy, setBusy] = useState(false)
  async function refresh(): Promise<void> {
    setDirectory(await actions.keyDirectory())
    setFailed(false)
  }
  useEffect(() => {
    let alive = true
    void actions.keyDirectory().then((value) => { if (alive) setDirectory(value) }, () => { if (alive) setFailed(true) })
    return () => { alive = false }
  }, [actions, importRevision])
  if (editing !== null && directory !== null) return (
    <KeyEditor key={typeof editing === 'string' ? editing : editing.id} actions={actions} test={test} t={t}
      revision={directory.revision} profile={editing === 'new' ? undefined : editing}
      close={() => { setEditing(null) }} saved={async () => { await refresh(); setEditing(null) }} />
  )
  return (
    <section className={css.section} aria-label={t('apiConnections')}>
      <div className={css.row}>
        <h3>{t('apiConnections')}</h3>
        <div className={css.actions}>
          {openNewApi !== undefined && <Button variant="outline" size="sm" onClick={openNewApi}>{t('connectNewApi')}</Button>}
          <Button variant="outline" size="sm" disabled={directory === null} onClick={() => { setEditing('new') }}>{t('addKey')}</Button>
        </div>
      </div>
      {directory === null && !failed && <p>{t('loading')}</p>}
      {directory?.profiles.length === 0 && <p>{t('noConnections')}</p>}
      {directory?.profiles.map(profile => (
        <section className={css.card} aria-label={profile.name} key={profile.id}>
          <ProviderCardContent provider={profile.id} name={profile.name} description={profile.baseUrl}
            detail={t('modelCount', { count: profile.models.length })} models={profile.models}
            actions={actions} test={test} t={t} saved={refresh}
            remove={async (model) => {
              await actions.saveKeyProfile({ ...profile, revision: directory.revision, models: profile.models.filter(id => id !== model) })
              await refresh()
            }}
            discovery={{
              disabled: busy,
              load: signal => actions.discoverKeyModels({ ...profile, revision: directory.revision }, signal),
              add: async (models) => {
                await actions.saveKeyProfile({
                  ...profile, revision: directory.revision, models: [...new Set([...profile.models, ...models])],
                })
                await refresh()
              },
            }}
            buttons={[
              { id: 'edit', label: t('editConnection'), disabled: busy, run: () => { setEditing(profile) } },
              { id: 'remove', label: t('removeConnection'), disabled: busy, run: () => {
                if (!window.confirm(t('confirmRemove'))) return
                setBusy(true)
                void actions.removeKeyProfile(profile.id, directory.revision).then(refresh, () => { setFailed(true) })
                  .finally(() => { setBusy(false) })
              } },
            ]} />
        </section>
      ))}
      {failed && <p role="alert">{t('failed')} <Button variant="ghost" size="sm" onClick={() => { void refresh().catch(() => { setFailed(true) }) }}>{t('retryImport')}</Button></p>}
    </section>
  )
}

function KeyEditor({ actions, t, revision, profile, close, saved }: Props & {
  revision: number
  profile: KeyProfile | undefined
  close: () => void
  saved: () => Promise<void>
}) {
  const [name, setName] = useState(profile?.name ?? '')
  const [baseUrl, setBaseUrl] = useState(profile?.baseUrl ?? '')
  const [api, setApi] = useState(profile?.api ?? 'openai-completions')
  const [key, setKey] = useState('')
  const [models, setModels] = useState(profile?.models ?? [])
  const [modelOptions, setModelOptions] = useState<Record<string, ModelOptions>>(profile?.modelOptions ?? {})
  const [editingModel, setEditingModel] = useState<{ model: string; effective: ModelOptions } | null>(null)
  const [candidates, setCandidates] = useState(profile?.models ?? [])
  const [manual, setManual] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const input: KeyProfileInput = {
    ...profile === undefined ? {} : { id: profile.id },
    revision, name, baseUrl, api, models, modelOptions, ...key === '' ? {} : { apiKey: key },
  }
  async function run(action: () => Promise<void>): Promise<void> {
    setBusy(true)
    setError('')
    try { await action() } catch { setError(t('keyFailed')) } finally { setBusy(false) }
  }
  const [reading, setReading] = useState<'idle' | 'reading' | 'failed'>('idle')
  const [readNonce, setReadNonce] = useState(0)
  const readDrafts = useRef(new Set<string>())
  const draftRef = useRef(input)
  useEffect(() => { draftRef.current = input })
  const readReady = readableEndpoint(baseUrl) && (key !== '' || profile?.hasKey === true)
  // One read per distinct draft once the endpoint and key are present; a changed draft aborts its predecessor.
  useEffect(() => {
    if (!readReady) return
    const draft = `${api}|${baseUrl}|${key}`
    if (readDrafts.current.has(draft)) return
    const controller = new AbortController()
    const timer = setTimeout(() => {
      readDrafts.current.add(draft)
      setReading('reading')
      void actions.discoverKeyModels(draftRef.current, controller.signal).then((found) => {
        if (controller.signal.aborted) return
        setCandidates(previous => [...new Set([...previous, ...found])])
        setReading('idle')
      }, () => {
        if (controller.signal.aborted) return
        readDrafts.current.delete(draft)
        setReading('failed')
      })
    }, AUTO_READ_DEBOUNCE_MS)
    return () => { clearTimeout(timer); controller.abort() }
  }, [actions, api, baseUrl, key, readReady, readNonce])
  return (
    <section className={css.section} aria-label={t('keyEditor')}>
      <div className={css.row}><h3>{t(profile ? 'editConnection' : 'addKey')}</h3>
        <Button variant="outline" size="sm" disabled={busy} onClick={close}>{t('back')}</Button></div>
      <form className={css.card} onSubmit={(event) => {
        event.preventDefault()
        void run(async () => { await actions.saveKeyProfile(input); setKey(''); await saved() })
      }}>
        {profile === undefined && <label>{t('providerPreset')}
          <select aria-label={t('providerPreset')} defaultValue="" disabled={busy} onChange={(event) => {
            const preset = PRESETS.find(item => item[0] === event.currentTarget.value)
            setName(preset?.[1] ?? '')
            setBaseUrl(preset?.[2] ?? '')
            setKey(preset?.[3] ?? '')
            setCandidates([])
            setModels([])
            setModelOptions({})
          }}>
            <option value="">{t('customProvider')}</option>
            {PRESETS.map(preset => <option value={preset[0]} key={preset[0]}>{preset[1]}</option>)}
          </select>
        </label>}
        <label>{t('providerName')}<Input className={css.input ?? ''} required maxLength={128} value={name} disabled={busy}
          onChange={(event) => { setName(event.currentTarget.value) }} /></label>
        <label>{t('apiEndpoint')}<Input className={css.input ?? ''} required type="url" value={baseUrl} disabled={busy}
          onChange={(event) => { setBaseUrl(event.currentTarget.value) }} /></label>
        <label>{t('protocol')}<select aria-label={t('protocol')} value={api} disabled={busy} onChange={(event) => { setApi(event.currentTarget.value) }}>
          <option value="openai-completions">{t('protocolCompletions')}</option>
          <option value="openai-responses">{t('protocolResponses')}</option>
          <option value="anthropic-messages">{t('protocolMessages')}</option>
        </select></label>
        <label>{t('apiKey')}<Input className={css.input ?? ''} type="password" autoComplete="off" value={key} disabled={busy}
          placeholder={profile?.hasKey ? t('savedKey') : undefined} onChange={(event) => { setKey(event.currentTarget.value) }} /></label>
        <ModelPicker current={models} buttonText={t('readModels')} disabled={busy || baseUrl === ''} t={t}
          load={signal => actions.discoverKeyModels(input, signal)} add={(found) => {
            setCandidates([...new Set([...candidates, ...found])]); setModels([...new Set([...models, ...found])])
            return Promise.resolve()
          }} />
        <div className={css.candidates} aria-label={t('selectModels')}>
          {reading === 'reading' && <p role="status">{t('loading')}</p>}
          {reading === 'failed' && <p role="alert">{t('fetchModelsFailed')}
            <Button variant="ghost" size="sm" disabled={busy}
              onClick={() => { setReading('idle'); setReadNonce(count => count + 1) }}>{t('retryImport')}</Button>
          </p>}
          {candidates.map(model => <div className={css.row} role="group" aria-label={model} key={model}><label className={css.modelChoice}>
            <input type="checkbox" checked={models.includes(model)} disabled={busy}
              onChange={(event) => { setModels(event.currentTarget.checked ? [...models, model] : models.filter(id => id !== model)) }} />
            {model}
          </label><Tooltip label={t('modelSettings')} side="top" portal>
            <Button variant="ghost" size="sm" className={css.modelIconButton} aria-label={t('modelSettings')}
              icon={<IconSettingsOutlineRegular size={16} />} disabled={busy || !models.includes(model)}
              onClick={() => { void run(async () => {
                const effective = await actions.getModelDefaults(api, model, profile?.id)
                setEditingModel({ model, effective })
              }) }} />
          </Tooltip></div>)}
        </div>
        <label>{t('manualModel')}<Input className={css.input ?? ''} value={manual} disabled={busy} onChange={(event) => { setManual(event.currentTarget.value) }} /></label>
        <Button variant="outline" size="sm" type="button" disabled={busy || manual.trim() === ''} onClick={() => {
          const id = manual.trim()
          setCandidates([...new Set([...candidates, id])]); setModels([...new Set([...models, id])]); setManual('')
        }}>{t('addModel')}</Button>
        {error && <p role="alert">{error}</p>}
        <Button variant="outline" size="sm" type="submit" disabled={busy || models.length === 0}>{t(busy ? 'loading' : 'saveConnection')}</Button>
      </form>
      {editingModel !== null && <ModelOptionsEditor model={editingModel.model} options={modelOptions[editingModel.model] ?? {}}
        effective={editingModel.effective} t={t}
        close={() => { setEditingModel(null) }} save={(options) => {
          setModelOptions({ ...modelOptions, [editingModel.model]: options })
          return Promise.resolve()
        }} />}
    </section>
  )
}
