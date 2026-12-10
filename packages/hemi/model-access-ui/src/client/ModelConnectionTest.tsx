import { useCallback, useEffect, useRef, useState } from 'react'
import { Button, IconLoadingOutlineRegular, IconPlayOutlineRegular, IconTrashOutlineRegular, Tooltip } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { ModelAccessActions, ModelTest } from './types.ts'
import { SavedModelOptions } from './ModelOptionsEditor.tsx'
import type { NS } from './copy.ts'
import css from './page.module.css'

/**
 * Run the saved route with row-local cancellation and app-wide failure feedback.
 * @param props - Saved route, connection operations and localized copy.
 * @returns the model row with its test result and actions.
 */
export function ModelConnectionTest({ provider, model, test, remove, actions, saved, modelUnavailable, selection, t }:
PropsLocale<typeof NS> & {
  provider: string
  model: string
  test: ModelTest
  modelUnavailable?: boolean
  remove?: () => Promise<void>
  actions: ModelAccessActions
  saved?: () => Promise<void>
  /** Optional local enablement; does not revoke the provider credential. */
  selection?: { enabled: boolean; busy: boolean; disabled: boolean; label: string; change: (enabled: boolean) => void }
}) {
  const [status, setStatus] = useState<'testingModel' | 'modelToolOk' | 'modelResponseOk' | null>(null)
  const testing = status === 'testingModel'
  const [removing, setRemoving] = useState(false)
  const active = useRef<AbortController | null>(null)
  useEffect(() => () => { active.current?.abort() }, [])
  const run = useCallback(async (): Promise<void> => {
    if (active.current !== null || modelUnavailable) return
    const request = new AbortController()
    active.current = request
    setStatus('testingModel')
    try {
      const toolCall = await test(provider, model, request.signal)
      if (!request.signal.aborted) setStatus(toolCall ? 'modelToolOk' : 'modelResponseOk')
    } catch (_error: unknown) {
      if (!request.signal.aborted) {
        setStatus(null)
        actions.reportModelFailure({ operation: 'test', model })
      }
    } finally {
      if (active.current === request) active.current = null
    }
  }, [actions, model, modelUnavailable, provider, test])
  const runTest = useCallback((): void => { void run() }, [run])
  return (
    <div className={css.modelTestRow} role="group" aria-label={model}>
      {selection === undefined ? <span className={css.modelName}>{model}</span>
        : <label className={css.modelChoice}>
          <input type="checkbox" checked={selection.enabled} aria-label={selection.label}
            disabled={selection.busy || selection.disabled || testing || removing} aria-busy={selection.busy}
            onChange={(event) => { selection.change(event.currentTarget.checked) }} />
          <span className={css.modelName}>{model}</span>
        </label>}
      <div className={css.actions}>
        <SavedModelOptions provider={provider} model={model} actions={actions} t={t}
          disabled={testing || removing || modelUnavailable === true} {...saved === undefined ? {} : { saved }} />
        {status !== null && status !== 'testingModel' && <small role="status">{t(status)}</small>}
        <Tooltip label={t(testing ? 'testingModel' : 'testModel')} side="top" portal>
          <Button variant="ghost" size="sm" className={css.modelIconButton}
            aria-label={t(testing ? 'testingModel' : 'testModel')} aria-busy={testing}
            icon={testing ? <IconLoadingOutlineRegular size={16} className={css.modelTestSpinner} /> : <IconPlayOutlineRegular size={16} />}
            disabled={testing || removing || modelUnavailable === true} onClick={runTest} />
        </Tooltip>
        {remove !== undefined && <Tooltip label={t('deleteModel')} side="top" portal>
          <RemoveModelButton model={model} remove={remove} disabled={testing || removing} actions={actions}
            setRemoving={setRemoving} t={t} />
        </Tooltip>}
      </div>
    </div>
  )
}

/**
 * Delete one saved model after confirmation, with row-local busy state.
 * @param props - Model identity, removal operation, busy flag and localized copy.
 * @returns the delete button.
 */
function RemoveModelButton({ model, remove, disabled, actions, setRemoving, t }: PropsLocale<typeof NS> & {
  model: string
  remove: () => Promise<void>
  disabled: boolean
  actions: ModelAccessActions
  setRemoving: (removing: boolean) => void
}) {
  const removeModel = useCallback((): void => {
    if (!window.confirm(t('confirmDeleteModel', { model }))) return
    setRemoving(true)
    void remove().catch((_error: unknown) => { actions.reportModelFailure({ operation: 'remove', model }) })
      .finally(() => { setRemoving(false) })
  }, [actions, model, remove, setRemoving, t])
  return <Button variant="ghost" size="sm" className={`${css.modelIconButton} ${css.dangerAction}`}
    aria-label={t('deleteModel')} icon={<IconTrashOutlineRegular size={16} />} disabled={disabled} onClick={removeModel} />
}
