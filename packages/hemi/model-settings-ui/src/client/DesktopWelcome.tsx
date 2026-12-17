/** Provider-neutral, device-local introduction hosted by the settings coordinator. */
import { useCallback, useEffect, useRef, useState } from 'react'
import type { SettingsOnboardingOwnerProps } from '@deepseek-ai/dsh-client-ui-settings/client'
import { Button, Modal } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { HostObservable, InjectFace } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { en } from './locales.ts'
import css from './DesktopWelcome.module.css'

/** Local introduction state as the Host reports it. */
export interface DesktopWelcomeState { readonly enabled: boolean; readonly completed: boolean }

/** Local introduction facts and actions; no provider account or credential values reach this view. */
export interface DesktopWelcomeInjected {
  hooks: {
    /** Whether the completion marker is recorded; a recorded marker ends this step without painting. */
    completed: HostObservable<boolean>
  }
  /** The registration-time setup read failed, so the view offers a retry instead of its actions. */
  loadFailed: boolean
  /** Re-read local setup; a recorded completion marker is published to `hooks.completed`. */
  reload: () => Promise<DesktopWelcomeState>
  t: (key: keyof typeof en) => string
  /** Save the completion marker, then publish it to `hooks.completed`. */
  acknowledge: () => Promise<void>
}

/**
 * Show one provider-neutral introduction until its completion marker is recorded. The coordinator
 * mounts a registered step again for every blank main Session and forgets its own completions once a
 * Session leaves the blank state, so the step yields from the marker on every mount. Failed
 * persistence leaves the introduction available for retry.
 * @param props - settings navigation, the completion marker, localized copy and local completion actions.
 * @returns nothing once the marker is recorded, otherwise the native-style welcome page with model setup and workspace entry.
 */
export function DesktopWelcome({ complete, openSection, useCompleted, loadFailed, reload, acknowledge, t }:
  SettingsOnboardingOwnerProps & InjectFace<DesktopWelcomeInjected>) {
  const completed = useCompleted(value => value)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(loadFailed ? 'load' : '')
  const yielded = useRef(false)
  const yieldStep = useCallback((): void => {
    if (yielded.current) return
    yielded.current = true
    complete()
  }, [complete])
  const finish = useCallback(async (configure: boolean): Promise<void> => {
    if (busy) return
    setBusy(true)
    setFailed('')
    try {
      await acknowledge()
      yieldStep()
      if (configure) openSection('hemi-model-access')
    } catch (_error: unknown) {
      setFailed('save')
      setBusy(false)
    }
  }, [busy, acknowledge, yieldStep, openSection])
  const retry = useCallback(async (): Promise<void> => {
    if (busy) return
    setBusy(true)
    try {
      const state = await reload()
      if (!state.enabled) yieldStep()
      else setFailed('')
    } catch (_error: unknown) {
      setFailed('load')
    } finally { setBusy(false) }
  }, [busy, reload, yieldStep])
  const close = useCallback((): void => { if (!busy && failed !== 'load') void finish(false) }, [busy, failed, finish])
  const retryLoad = useCallback((): void => { void retry() }, [retry])
  const configureModels = useCallback((): void => { void finish(true) }, [finish])
  const enterWorkspace = useCallback((): void => { void finish(false) }, [finish])
  useEffect(() => { if (completed) yieldStep() }, [completed, yieldStep])
  if (completed) return null
  return <Modal open headless title={t('welcomeTitle')} className={`${css.page}`} backdropBlur={false}
    onClose={close}>
    <div className={css.titlebar} data-window-drag aria-hidden="true" />
    <main className={css.welcome} aria-busy={busy} aria-labelledby="hemi-welcome-heading">
      <div className={css.brand}>{t('welcomeBrand')}</div>
      <div className={css.tagline}>
        <h1 id="hemi-welcome-heading">{t('welcomeHeading')}</h1>
        <p>{t('welcomeDescription')}</p>
      </div>
      <div className={css.actions}>
        {failed === 'load' ? <Button className={css.primary} disabled={busy} data-modal-autofocus
          onClick={retryLoad}>{t('retry')}</Button> : <>
          <Button className={css.primary} disabled={busy} data-modal-autofocus
            onClick={configureModels}>{t('configureModels')}</Button>
          <Button className={css.secondary} disabled={busy} onClick={enterWorkspace}>{t('enterWorkspace')}</Button>
        </>}
        {failed !== '' && <p className={css.error} role="alert">{t(failed === 'load' ? 'welcomeLoadFailed' : 'welcomeFailed')}</p>}
      </div>
    </main>
  </Modal>
}
