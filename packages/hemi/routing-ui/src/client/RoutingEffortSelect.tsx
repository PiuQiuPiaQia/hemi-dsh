/** Four conversation-scoped effort choices for automatic model routing. */
import type {} from './model-picker/slots.ts'
import { useCallback, useRef, useState } from 'react'
import clsx from 'clsx'
import { IconChevronDownOutlineRegular, Menu, userErrorMessage } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { HostObservable, InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { RemoteFailure } from '@deepseek-ai/dsh-typert-protocol'
import type { ConfigFormSnapshot } from '@deepseek-ai/dsh-client-ui-settings/client'
import type { HemiRoutingEffort } from '@deepseek-ai/dsh-hemi-routing/client'
import type { RoutingConfig } from './types.ts'
import type { NS } from './locales.ts'
import css from './model-picker/ModelSelect.module.css'

/** Accepted effort levels, ordered from least to most deliberate. */
const LEVELS = ['low', 'medium', 'high', 'max'] as const

/** Saved settings and command supplied by the routing registration. */
export interface RoutingEffortInjected {
  hooks: { routingSettings: HostObservable<ConfigFormSnapshot<RoutingConfig>> }
  /** Save the choice without changing automatic routing mode; null means accepted. */
  setEffort: (effort: HemiRoutingEffort) => Promise<RemoteFailure | null>
}

/** Rendered routing effort bindings, including the model-menu owner's failure surface. */
export type RoutingEffortProps = InjectFace<RoutingEffortInjected> & PropsLocale<typeof NS>
  & Pick<PropsRuntime<'conversation.input.model.effort'>, 'sessionId' | 'locked' | 'reportFailure'>

/**
 * Show accepted values and report rejected saves through the composer owner.
 * @param props - conversation settings, locale and persistence bindings.
 * @returns the independent routing effort button and menu.
 */
export function RoutingEffortSelect({ sessionId, locked, reportFailure, useRoutingSettings, setEffort, t }: RoutingEffortProps) {
  const settings = useRoutingSettings(value => value)
  const [open, setOpen] = useState(false)
  const [pending, setPending] = useState(false)
  const choosing = useRef(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const level = settings.status === 'ready'
    ? settings.value?.sessionEfforts?.[sessionId] ?? settings.value?.defaultReasoningEffort ?? 'high' : 'high'
  const disabled = locked || settings.status !== 'ready' || !settings.writable
  const save = useCallback(async (next: HemiRoutingEffort): Promise<void> => {
    if (disabled || choosing.current) return
    trigger.current?.focus()
    choosing.current = true
    setPending(true)
    try {
      const failure = await setEffort(next)
      if (failure === null) setOpen(false)
      else reportFailure(t('effort.failed', { message: userErrorMessage(t, failure) }))
    } catch (error) {
      reportFailure(t('effort.failed', { message: userErrorMessage(t, error) }))
    } finally {
      choosing.current = false
      setPending(false)
    }
  }, [disabled, reportFailure, setEffort, t])
  const closeMenu = useCallback((): void => { setOpen(false) }, [])
  const chooseLevel = useCallback((id: string): void => {
    const next = LEVELS.find(candidate => candidate === id)
    if (next !== undefined) void save(next)
  }, [save])
  return <Menu open={open && !disabled} onClose={closeMenu} portal side="top" align="end" autoFocus
    selectedId={level} items={LEVELS.map(id => ({ id, label: t(`effort.${id}`), disabled: pending }))}
    onSelect={chooseLevel}
    anchor={<button ref={trigger} type="button" className={clsx(css.trigger, css.effortTrigger)}
      disabled={disabled} aria-label={t('effort.label')} aria-description={t(`effort.${level}`)}
      aria-haspopup="menu" aria-expanded={open && !disabled} aria-busy={pending}
      onClick={() => { trigger.current?.focus(); setOpen(!open) }}>
      <span className={css.effortLabel}>{t(`effort.${level}`)}</span>
      <IconChevronDownOutlineRegular className={clsx(css.chevron, open && css.chevronOpen)} />
    </button>}
  />
}
