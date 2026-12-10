/** Explicit per-model capability editing for drafts and saved connections. */
import { useCallback, useState, type ChangeEvent } from 'react'
import { Button, IconSettingsOutlineRegular, Input, Modal, Tooltip } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { ModelOptions, ModelOptionsView } from '@deepseek-ai/dsh-hemi-model-access/types'
import type { ModelAccessActions } from './types.ts'
import type { NS } from './copy.ts'
import css from './page.module.css'

type Props = PropsLocale<typeof NS>

/** Parse an optional capacity field; a blank field leaves the option unset. */
function capacity(value: string): number | undefined { return value.trim() === '' ? undefined : Number(value) }

/** Fields an open editor holds while the dialog is open. */
type DraftFields = {
  model: string
  options: ModelOptions
  effective: ModelOptions
  name: string
  context: string
  contextWindow: number | undefined
  output: string
  maxTokens: number | undefined
  input: readonly ('text' | 'image')[]
}

/**
 * Apply the draft's changed fields to the saved options, keeping every untouched option.
 * @param draft - Current field values and the saved options they derive from.
 * @returns the options a save writes.
 */
function draftOptions(draft: DraftFields): ModelOptions {
  const initial = { ...draft.effective, ...draft.options }
  const next: ModelOptions = { ...draft.options }
  if (draft.name !== (initial.name ?? draft.model)) {
    delete next.name
    if (draft.name.trim() !== '') next.name = draft.name.trim()
  }
  if (draft.context !== (initial.contextWindow?.toString() ?? '')) {
    delete next.contextWindow
    if (draft.contextWindow !== undefined) next.contextWindow = draft.contextWindow
  }
  if (draft.output !== (initial.maxTokens?.toString() ?? '')) {
    delete next.maxTokens
    if (draft.maxTokens !== undefined) next.maxTokens = draft.maxTokens
  }
  const initialInput = initial.input ?? ['text']
  if (draft.input.length !== initialInput.length || draft.input.some(type => !initialInput.includes(type))) next.input = draft.input
  return next
}

/**
 * Edit the four model fields supported by the connection page.
 * @param props - Explicit overrides, effective values, save callback and localized copy.
 * @returns an isolated draft dialog; cancellation performs no write.
 */
export function ModelOptionsEditor({ model, options, effective, save, close, t }: Props & {
  model: string
  options: ModelOptions
  effective: ModelOptions
  save: (options: ModelOptions) => Promise<void>
  close: () => void
}) {
  const initial = { ...effective, ...options }
  const [name, setName] = useState(initial.name ?? model)
  const [context, setContext] = useState(initial.contextWindow?.toString() ?? '')
  const [output, setOutput] = useState(initial.maxTokens?.toString() ?? '')
  const [input, setInput] = useState<readonly ('text' | 'image')[]>(initial.input ?? ['text'])
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const contextWindow = capacity(context)
  const maxTokens = capacity(output)
  const invalidCapacity = [contextWindow, maxTokens].some(value => value !== undefined && (!Number.isSafeInteger(value) || value <= 0))
  const invalidInput = input.length === 0
  const closeDialog = useCallback((): void => { if (!busy) close() }, [busy, close])
  const saveDraft = useCallback((): void => {
    setBusy(true); setFailed(false)
    void save(draftOptions({ model, options, effective, name, context, contextWindow, output, maxTokens, input }))
      .then(close, () => { setFailed(true) }).finally(() => { setBusy(false) })
  }, [close, context, contextWindow, effective, input, maxTokens, model, name, options, output, save])
  const changeName = useCallback((event: ChangeEvent<HTMLInputElement>): void => { setName(event.currentTarget.value) }, [])
  const changeContext = useCallback((event: ChangeEvent<HTMLInputElement>): void => { setContext(event.currentTarget.value) }, [])
  const changeOutput = useCallback((event: ChangeEvent<HTMLInputElement>): void => { setOutput(event.currentTarget.value) }, [])
  return (
    <Modal open title={t('modelSettings')} closeLabel={t('close')} onClose={closeDialog}
      description={model} className={css.modelDialog ?? ''} contentClassName={`${css.dialogContent} scrollable`}
      footer={<div className={css.actions}>
        <Button variant="outline" disabled={busy} onClick={close}>{t('cancel')}</Button>
        <Button variant="primary" disabled={busy || invalidCapacity || invalidInput} onClick={saveDraft}>
          {t(busy ? 'loading' : 'saveModel')}</Button>
      </div>}>
      <div className={css.dialogForm}>
        <label>{t('modelDisplayName')}<Input className={css.input ?? ''} value={name} disabled={busy} placeholder={model}
          onChange={changeName} /></label>
        <div className={css.capacityFields}>
          <label>{t('contextWindow')}<Input className={css.input ?? ''} inputMode="numeric" value={context} disabled={busy}
            aria-invalid={contextWindow !== undefined && (!Number.isSafeInteger(contextWindow) || contextWindow <= 0)}
            onChange={changeContext} /></label>
          <label>{t('maxTokens')}<Input className={css.input ?? ''} inputMode="numeric" value={output} disabled={busy}
            aria-invalid={maxTokens !== undefined && (!Number.isSafeInteger(maxTokens) || maxTokens <= 0)}
            onChange={changeOutput} /></label>
        </div>
        {invalidCapacity && <p role="alert">{t('invalidCapacity')}</p>}
        <fieldset className={css.inputTypes} disabled={busy}>
          <legend>{t('inputTypes')}</legend>
          {(['text', 'image'] as const).map(type => <label className={css.modelChoice} key={type}>
            <input type="checkbox" checked={input.includes(type)} onChange={(event) => {
              setInput(event.currentTarget.checked ? [...input, type] : input.filter(item => item !== type))
            }} />{t(type === 'text' ? 'textInput' : 'imageInput')}
          </label>)}
          {invalidInput && <p role="alert">{t('inputRequired')}</p>}
        </fieldset>
        {failed && <p role="alert">{t('modelSaveFailed')}</p>}
      </div>
    </Modal>
  )
}

/**
 * Load saved model settings on demand and retain the observed revision until save.
 * @param props - Saved model identity, owner actions and localized copy.
 * @returns a settings button and its model editor.
 */
export function SavedModelOptions({ provider, model, actions, t, disabled, saved }: Props & {
  provider: string
  model: string
  actions: ModelAccessActions
  disabled: boolean
  saved?: () => Promise<void>
}) {
  const [view, setView] = useState<ModelOptionsView | null>(null)
  const [loading, setLoading] = useState(false)
  const [failed, setFailed] = useState(false)
  const loadOptions = useCallback((): void => {
    setLoading(true); setFailed(false)
    void actions.getModelOptions(provider, model).then(setView, () => { setFailed(true) }).finally(() => { setLoading(false) })
  }, [actions, model, provider])
  const closeEditor = useCallback((): void => { setView(null) }, [])
  return <>
    <Tooltip label={t('modelSettings')} side="top" portal>
      <Button variant="ghost" size="sm" className={css.modelIconButton} aria-label={t('modelSettings')}
        icon={<IconSettingsOutlineRegular size={16} />} disabled={disabled || loading} aria-busy={loading} onClick={loadOptions} />
    </Tooltip>
    {failed && <small role="alert">{t('failed')}</small>}
    {view !== null && <SavedOptionsEditor provider={provider} model={model} view={view} actions={actions} saved={saved}
      close={closeEditor} setFailed={setFailed} t={t} />}
  </>
}

/**
 * Save edits to one loaded model settings view.
 * @param props - Model identity, loaded view, owner actions and localized copy.
 * @returns the model settings editor for that view.
 */
function SavedOptionsEditor({ provider, model, view, actions, saved, close, setFailed, t }: Props & {
  provider: string
  model: string
  view: ModelOptionsView
  actions: ModelAccessActions
  saved: (() => Promise<void>) | undefined
  close: () => void
  setFailed: (failed: boolean) => void
}) {
  const save = useCallback(async (options: ModelOptions): Promise<void> => {
    await actions.saveModelOptions(provider, model, options, view.revision)
    try { await saved?.() } catch { setFailed(true) }
  }, [actions, model, provider, saved, setFailed, view.revision])
  return <ModelOptionsEditor model={model} options={view.options} effective={view.effective} t={t} close={close} save={save} />
}
