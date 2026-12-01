/** Searchable model discovery dialog shared by subscriptions and API connections. */
import { useEffect, useRef, useState } from 'react'
import { Button, IconDownloadOutlineRegular, Input, Modal, Tooltip } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { NS } from './copy.ts'
import css from './page.module.css'
import picker from './ModelPicker.module.css'

/**
 * Fetch candidates only on demand and apply selections only after confirmation.
 * @param props - Current IDs, cancellable discovery, explicit addition, localized copy and an optional compact trigger.
 * @returns a discovery button and its selection dialog.
 */
export function ModelPicker({ current, load, add, t, buttonText, disabled = false, iconOnly = false }: PropsLocale<typeof NS> & {
  current: string[]
  load: (signal: AbortSignal) => Promise<string[]>
  add: (models: string[]) => Promise<void>
  buttonText?: string
  disabled?: boolean
  iconOnly?: boolean
}) {
  const [open, setOpen] = useState(false)
  const [candidates, setCandidates] = useState<string[]>([])
  const [selected, setSelected] = useState<string[]>([])
  const [query, setQuery] = useState('')
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)
  const active = useRef<AbortController | null>(null)
  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false; active.current?.abort() }
  }, [])
  function close(): void {
    if (saving) return
    active.current?.abort()
    setOpen(false)
  }
  async function discover(): Promise<void> {
    active.current?.abort()
    const request = new AbortController()
    active.current = request
    setOpen(true); setLoading(true); setFailed(false); setCandidates([]); setSelected([]); setQuery('')
    try {
      const value = await load(request.signal)
      if (!request.signal.aborted) setCandidates([...new Set(value)])
    } catch {
      if (!request.signal.aborted) setFailed(true)
    } finally {
      if (!request.signal.aborted) setLoading(false)
    }
  }
  const available = candidates.filter(model => !current.includes(model))
  const visible = available.filter(model => model.toLowerCase().includes(query.trim().toLowerCase()))
  const allVisible = visible.length > 0 && visible.every(model => selected.includes(model))
  const label = buttonText ?? t('fetchModels')
  const trigger = <Button variant="ghost" size="sm" disabled={disabled} aria-label={iconOnly ? label : undefined}
    icon={iconOnly ? <IconDownloadOutlineRegular size={14} /> : undefined}
    onClick={() => { void discover() }}>{iconOnly ? null : label}</Button>
  return (
    <div className={css.modelPicker}>
      {iconOnly ? <Tooltip label={label}>{trigger}</Tooltip> : trigger}
      <Modal open={open} title={t('chooseModels')} closeLabel={t('close')} onClose={close}
        className={`${css.modelDialog} ${picker.dialog}`} contentClassName={`${picker.content} scrollable`}
        footer={<div className={picker.footer}>
          <span className={picker.selection} role="status">{t('selectedModels', { count: selected.length })}</span>
          <Button variant="outline" disabled={saving} onClick={close}>{t('cancel')}</Button>
          <Button className={picker.confirm} variant="primary" disabled={loading || saving || selected.length === 0} onClick={() => {
            setSaving(true); setFailed(false)
            void add(selected).then(() => { if (mounted.current) setOpen(false) }, () => { if (mounted.current) setFailed(true) })
              .finally(() => { if (mounted.current) setSaving(false) })
          }}>{t(saving ? 'loading' : 'addModels')}</Button>
        </div>}>
        <div className={picker.body}>
          <Input className={css.input ?? ''} type="search" aria-label={t('searchModels')} placeholder={t('searchModels')}
            value={query} disabled={loading || saving} onChange={(event) => { setQuery(event.currentTarget.value) }} />
          <div className={picker.toolbar}>
            <Button variant="ghost" size="sm" disabled={loading || saving || visible.length === 0} onClick={() => {
              setSelected(allVisible ? selected.filter(model => !visible.includes(model)) : [...new Set([...selected, ...visible])])
            }}>{t(allVisible ? 'deselectAll' : 'selectAll')}</Button>
            <Button variant="ghost" size="sm" disabled={loading || saving} onClick={() => { void discover() }}>{t('refreshModels')}</Button>
          </div>
          <div className={`${picker.candidates} scrollable`} aria-busy={loading}>
            {loading ? <p className={picker.empty} role="status">{t('loading')}</p>
              : !failed && available.length === 0 ? <p className={picker.empty}>{t('noNewModels')}</p>
                : visible.length === 0 && !failed ? <p className={picker.empty}>{t('noMatches')}</p> : null}
            {visible.map(model => <label className={picker.choice} key={model}>
              <input type="checkbox" checked={selected.includes(model)} disabled={saving}
                onChange={(event) => {
                  setSelected(event.currentTarget.checked ? [...selected, model] : selected.filter(id => id !== model))
                }} />
              <span className={css.modelName}>{model}</span>
            </label>)}
          </div>
          {failed && <p className={picker.failure} role="alert">{t('fetchModelsFailed')} <Button variant="ghost" size="sm" disabled={saving}
            onClick={() => { void discover() }}>{t('retryImport')}</Button></p>}
        </div>
      </Modal>
    </div>
  )
}
