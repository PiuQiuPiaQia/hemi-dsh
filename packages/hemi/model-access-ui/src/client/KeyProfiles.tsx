import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react'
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
  const refresh = useCallback(async (): Promise<void> => {
    setDirectory(await actions.keyDirectory())
    setFailed(false)
  }, [actions])
  useEffect(() => {
    let alive = true
    void actions.keyDirectory().then((value) => { if (alive) setDirectory(value) }, () => { if (alive) setFailed(true) })
    return () => { alive = false }
  }, [actions, importRevision])
  const closeEditor = useCallback((): void => { setEditing(null) }, [])
  const saveAndClose = useCallback(async (): Promise<void> => {
    await refresh()
    setEditing(null)
  }, [refresh])
  const addKey = useCallback((): void => { setEditing('new') }, [])
  const retry = useCallback((): void => { void refresh().catch(() => { setFailed(true) }) }, [refresh])
  if (editing !== null && directory !== null) return (
    <KeyEditor key={typeof editing === 'string' ? editing : editing.id} actions={actions} test={test} t={t}
      revision={directory.revision} profile={editing === 'new' ? undefined : editing}
      close={closeEditor} saved={saveAndClose} />
  )
  return (
    <section className={css.section} aria-label={t('apiConnections')}>
      <div className={css.row}>
        <h3>{t('apiConnections')}</h3>
        <div className={css.actions}>
          {openNewApi !== undefined && <Button variant="outline" size="sm" onClick={openNewApi}>{t('connectNewApi')}</Button>}
          <Button variant="outline" size="sm" disabled={directory === null} onClick={addKey}>{t('addKey')}</Button>
        </div>
      </div>
      {directory === null && !failed && <p>{t('loading')}</p>}
      {directory?.profiles.length === 0 && <p>{t('noConnections')}</p>}
      {directory?.profiles.map(profile => <KeyProfileCard key={profile.id} profile={profile} revision={directory.revision}
        busy={busy} actions={actions} test={test} t={t} saved={refresh} setEditing={setEditing} setBusy={setBusy}
        setFailed={setFailed} />)}
      {failed && <p role="alert">{t('failed')} <Button variant="ghost" size="sm" onClick={retry}>{t('retryImport')}</Button></p>}
    </section>
  )
}

/**
 * One saved connection card; edits and removals carry the directory revision they were read at.
 * @param props - Saved connection, revision, shared busy flags and localized copy.
 * @returns the connection card with its header operations and model rows.
 */
function KeyProfileCard({ profile, revision, busy, actions, test, t, saved, setEditing, setBusy, setFailed }: Props & {
  profile: KeyProfile
  revision: number
  busy: boolean
  saved: () => Promise<void>
  setEditing: (profile: KeyProfile) => void
  setBusy: (busy: boolean) => void
  setFailed: (failed: boolean) => void
}) {
  const remove = useCallback(async (model: string): Promise<void> => {
    await actions.saveKeyProfile({ ...profile, revision, models: profile.models.filter(id => id !== model) })
    await saved()
  }, [actions, profile, revision, saved])
  return (
    <section className={css.card} aria-label={profile.name}>
      <ProviderCardContent provider={profile.id} name={profile.name} description={profile.baseUrl}
        detail={t('modelCount', { count: profile.models.length })} models={profile.models}
        actions={actions} test={test} t={t} saved={saved}
        remove={remove}
        discovery={{
          disabled: busy,
          load: signal => actions.discoverKeyModels({ ...profile, revision }, signal),
          add: async (models) => {
            await actions.saveKeyProfile({
              ...profile, revision, models: [...new Set([...profile.models, ...models])],
            })
            await saved()
          },
        }}
        buttons={[
          { id: 'edit', label: t('editConnection'), disabled: busy, run: () => { setEditing(profile) } },
          { id: 'remove', label: t('removeConnection'), disabled: busy, run: () => {
            if (!window.confirm(t('confirmRemove'))) return
            setBusy(true)
            void actions.removeKeyProfile(profile.id, revision).then(saved, () => { setFailed(true) })
              .finally(() => { setBusy(false) })
          } },
        ]} />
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
  const input = useMemo<KeyProfileInput>(() => ({
    ...profile === undefined ? {} : { id: profile.id },
    revision, name, baseUrl, api, models, modelOptions, ...key === '' ? {} : { apiKey: key },
  }), [api, baseUrl, key, modelOptions, models, name, profile, revision])
  const run = useCallback(async (action: () => Promise<void>): Promise<void> => {
    setBusy(true)
    setError('')
    try { await action() } catch { setError(t('keyFailed')) } finally { setBusy(false) }
  }, [t])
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
  const changeName = useCallback((event: ChangeEvent<HTMLInputElement>): void => { setName(event.currentTarget.value) }, [])
  const changeBaseUrl = useCallback((event: ChangeEvent<HTMLInputElement>): void => { setBaseUrl(event.currentTarget.value) }, [])
  const changeKey = useCallback((event: ChangeEvent<HTMLInputElement>): void => { setKey(event.currentTarget.value) }, [])
  const changeManual = useCallback((event: ChangeEvent<HTMLInputElement>): void => { setManual(event.currentTarget.value) }, [])
  const loadDiscovery = useCallback((signal: AbortSignal): Promise<string[]> => actions.discoverKeyModels(input, signal),
    [actions, input])
  const addDiscovered = useCallback((found: string[]): Promise<void> => {
    setCandidates([...new Set([...candidates, ...found])]); setModels([...new Set([...models, ...found])])
    return Promise.resolve()
  }, [candidates, models])
  const toggleModel = useCallback((model: string, checked: boolean): void => {
    setModels(checked ? [...models, model] : models.filter(id => id !== model))
  }, [models])
  const openSettings = useCallback((model: string): void => {
    void run(async () => {
      const effective = await actions.getModelDefaults(api, model, profile?.id)
      setEditingModel({ model, effective })
    })
  }, [actions, api, profile?.id, run])
  const retryRead = useCallback((): void => { setReading('idle'); setReadNonce(count => count + 1) }, [])
  const addManual = useCallback((): void => {
    const id = manual.trim()
    setCandidates([...new Set([...candidates, id])]); setModels([...new Set([...models, id])]); setManual('')
  }, [candidates, manual, models])
  const closeOptions = useCallback((): void => { setEditingModel(null) }, [])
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
          onChange={changeName} /></label>
        <label>{t('apiEndpoint')}<Input className={css.input ?? ''} required type="url" value={baseUrl} disabled={busy}
          onChange={changeBaseUrl} /></label>
        <label>{t('protocol')}<select aria-label={t('protocol')} value={api} disabled={busy} onChange={(event) => { setApi(event.currentTarget.value) }}>
          <option value="openai-completions">{t('protocolCompletions')}</option>
          <option value="openai-responses">{t('protocolResponses')}</option>
          <option value="anthropic-messages">{t('protocolMessages')}</option>
        </select></label>
        <label>{t('apiKey')}<Input className={css.input ?? ''} type="password" autoComplete="off" value={key} disabled={busy}
          placeholder={profile?.hasKey ? t('savedKey') : undefined} onChange={changeKey} /></label>
        <ModelPicker current={models} buttonText={t('readModels')} disabled={busy || baseUrl === ''} t={t}
          load={loadDiscovery} add={addDiscovered} />
        <div className={css.candidates} aria-label={t('selectModels')}>
          {reading === 'reading' && <p role="status">{t('loading')}</p>}
          {reading === 'failed' && <p role="alert">{t('fetchModelsFailed')}
            <Button variant="ghost" size="sm" disabled={busy} onClick={retryRead}>{t('retryImport')}</Button>
          </p>}
          {candidates.map(model => <CandidateRow key={model} model={model} checked={models.includes(model)} disabled={busy}
            toggle={toggleModel} openSettings={openSettings} t={t} />)}
        </div>
        <label>{t('manualModel')}<Input className={css.input ?? ''} value={manual} disabled={busy} onChange={changeManual} /></label>
        <Button variant="outline" size="sm" type="button" disabled={busy || manual.trim() === ''} onClick={addManual}>
          {t('addModel')}</Button>
        {error && <p role="alert">{error}</p>}
        <Button variant="outline" size="sm" type="submit" disabled={busy || models.length === 0}>{t(busy ? 'loading' : 'saveConnection')}</Button>
      </form>
      {editingModel !== null && <EditingModelOptions editing={editingModel} modelOptions={modelOptions}
        setModelOptions={setModelOptions} close={closeOptions} t={t} />}
    </section>
  )
}

/**
 * One discovered model candidate with its enablement checkbox and settings entry.
 * @param props - Candidate id, selection state, staged toggles and localized copy.
 * @returns the candidate row.
 */
function CandidateRow({ model, checked, disabled, toggle, openSettings, t }: PropsLocale<typeof NS> & {
  model: string
  checked: boolean
  disabled: boolean
  toggle: (model: string, checked: boolean) => void
  openSettings: (model: string) => void
}) {
  const change = useCallback((event: ChangeEvent<HTMLInputElement>): void => {
    toggle(model, event.currentTarget.checked)
  }, [model, toggle])
  const settings = useCallback((): void => { openSettings(model) }, [model, openSettings])
  return <div className={css.row} role="group" aria-label={model}><label className={css.modelChoice}>
    <input type="checkbox" checked={checked} disabled={disabled} onChange={change} />
    {model}
  </label><Tooltip label={t('modelSettings')} side="top" portal>
    <Button variant="ghost" size="sm" className={css.modelIconButton} aria-label={t('modelSettings')}
      icon={<IconSettingsOutlineRegular size={16} />} disabled={disabled || !checked}
      onClick={settings} />
  </Tooltip></div>
}

/**
 * Edit one candidate's saved model settings and write them into the connection draft.
 * @param props - Candidate identity, draft options map, close callback and localized copy.
 * @returns the model settings editor for that candidate.
 */
function EditingModelOptions({ editing, modelOptions, setModelOptions, close, t }: PropsLocale<typeof NS> & {
  editing: { model: string; effective: ModelOptions }
  modelOptions: Record<string, ModelOptions>
  setModelOptions: (options: Record<string, ModelOptions>) => void
  close: () => void
}) {
  const save = useCallback((options: ModelOptions): Promise<void> => {
    setModelOptions({ ...modelOptions, [editing.model]: options })
    return Promise.resolve()
  }, [editing.model, modelOptions, setModelOptions])
  return <ModelOptionsEditor model={editing.model} options={modelOptions[editing.model] ?? {}} effective={editing.effective}
    t={t} close={close} save={save} />
}
