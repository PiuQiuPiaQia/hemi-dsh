/** Shared subscription card for account actions, usage and model management. */
import { useCallback, useState } from 'react'
import { Button, Input } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { LoginState, Subscription } from '@deepseek-ai/dsh-hemi-model-access/types'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { NS } from './copy.ts'
import { ProviderCardContent } from './ProviderCardContent.tsx'
import { VvcodeGroups, type VvcodeGroupControls } from './VvcodeGroups.tsx'
import type { SubscriptionBalance } from './ProviderUsage.tsx'
export type { SubscriptionBalance } from './ProviderUsage.tsx'
import type { ModelAccessActions, ModelTest } from './types.ts'
import css from './page.module.css'

type Props = PropsLocale<typeof NS> & { actions: ModelAccessActions }

/** Data and operations shared by every subscription card. */
export type SubscriptionCardProps = Props & {
  row: Subscription
  test: ModelTest
  pending: boolean
  attempt?: LoginState
  connect: () => Promise<void>
  disconnect: () => Promise<void>
  modelsChanged: () => Promise<void>
  /** True while the selected model list loads; omitted means it is ready. */
  modelLoading?: boolean
  accountFailed?: boolean
  balance?: SubscriptionBalance
  refreshBalance?: () => Promise<void>
  /** VVCode-only group facts and callbacks; other subscriptions omit them. */
  vvcodeGroups?: VvcodeGroupControls
}

/** @param props - account facts and native account operations. @returns the shared subscription card. */
export function SubscriptionCard({ row, actions, test, t, pending, attempt, connect, disconnect, modelsChanged,
  balance, refreshBalance, accountFailed, modelLoading, vvcodeGroups }: SubscriptionCardProps) {
  const [changing, setBusy] = useState(false)
  const busy = changing
  const accountBusy = busy || vvcodeGroups?.mutationBusy === true
  const expired = row.vvcode?.expired === true
  const [failed, setFailed] = useState(false)
  const change = useCallback(async (run: () => Promise<void>): Promise<void> => {
    setBusy(true)
    setFailed(false)
    try { await run() } catch { setFailed(true) } finally { setBusy(false) }
  }, [])
  const removeModel = useCallback(async (model: string): Promise<void> => {
    await actions.changeSubscriptionModel(row.id, model, false)
    await modelsChanged()
  }, [actions, modelsChanged, row.id])
  return <section className={css.card} aria-label={row.name}>
    <ProviderCardContent provider={row.id} name={row.name} description={t(expired ? 'vvcodeExpired' : row.connected ? 'connected' : 'disconnected')}
      models={row.connected && vvcodeGroups === undefined ? row.models : []} actions={actions} test={test} t={t} saved={modelsChanged}
      modelLoading={row.connected && modelLoading === true}
      modelUnavailable={expired}
      remove={removeModel}
      {...row.connected ? {
        ...vvcodeGroups === undefined ? { discovery: {
          disabled: busy || pending || expired || modelLoading === true,
          load: (signal: AbortSignal) => actions.subscriptionCandidates(row.id, signal),
          add: async (models: string[]) => {
            try { for (const model of models) await actions.changeSubscriptionModel(row.id, model, true) }
            finally { await modelsChanged() }
          },
        } } : {},
        usage: {
          actions, t, busy,
          ...row.quota ? { quota: { provider: row.id, identity: attempt?.id ?? row.id } } : {},
          ...balance === undefined ? {} : { balance },
          ...refreshBalance === undefined ? {} : { refreshBalance: () => {
            if (vvcodeGroups === undefined) void change(refreshBalance)
            else void refreshBalance()
          } },
        },
      } : {}}
      buttons={[
        { id: 'connect', label: t(row.connected ? 'reconnect' : 'connect'), disabled: accountBusy || pending,
          run: () => { void change(connect) } },
        ...row.connected ? [{ id: 'disconnect', label: t('disconnect'), disabled: accountBusy || pending,
          run: () => { void change(disconnect) } }] : [],
      ]} />
    {/* Authorization epochs own the editing scope; directory refreshes keep drafts and focus. */}
    {row.connected && vvcodeGroups !== undefined
      && <VvcodeGroups key={`${row.vvcode?.expiresAt ?? ''}/${attempt?.id ?? ''}/${attempt?.phase ?? ''}`}
        controls={vvcodeGroups} disabled={expired || busy || pending} actions={actions} test={test} t={t} />}
    {attempt !== undefined && (attempt.phase === 'pending'
      ? <LoginAttempt attempt={attempt} actions={actions} change={change} busy={busy} t={t} />
      : attempt.phase !== 'connected' && <p role="status">{t(attempt.phase === 'route-failed' ? 'routeFailed' : attempt.phase)}</p>)}
    {(failed || accountFailed) && <p role="alert">{t('failed')}</p>}
  </section>
}

function LoginAttempt({ attempt, actions, change, busy, t }: Props & {
  attempt: LoginState
  busy: boolean
  change: (run: () => Promise<void>) => Promise<void>
}) {
  const cancelAttempt = useCallback((): void => { void change(() => actions.cancel(attempt.id)) }, [actions, attempt.id, change])
  return (
    <div className={css.form}>
      <p role="status">{t('pending')}</p>
      {attempt.url && <a href={attempt.url} target="_blank" rel="noreferrer">{t('openLogin')}</a>}
      {attempt.code && <p>{t('code')} <code>{attempt.code}</code></p>}
      {attempt.prompt && (
        <form className={css.form} key={attempt.prompt.id} onSubmit={(event) => {
          event.preventDefault()
          const value = new FormData(event.currentTarget).get('answer')
          const id = attempt.prompt?.id
          if (typeof value === 'string' && id !== undefined) {
            event.currentTarget.reset()
            void change(() => actions.answer(attempt.id, id, value))
          }
        }}>
          <label>
            {attempt.prompt.message}
            {attempt.prompt.options === undefined
              ? <Input className={css.input ?? ''} name="answer" type={attempt.prompt.kind === 'secret' ? 'password' : 'text'} autoComplete="off" />
              : <select name="answer">{attempt.prompt.options.map(option => <option key={option.id} value={option.id}>{option.label}</option>)}</select>}
          </label>
          <Button type="submit" variant="outline" size="sm" disabled={busy}>{t('answer')}</Button>
        </form>
      )}
      <Button variant="outline" size="sm" disabled={busy} onClick={cancelAttempt}>
        {t('cancel')}
      </Button>
    </div>
  )
}
