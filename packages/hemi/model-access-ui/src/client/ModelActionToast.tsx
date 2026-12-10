/** Model-row failure feedback hosted by the shell, independently of the connection page. */
import { useCallback } from 'react'
import { createSnapshotStore } from '@deepseek-ai/dsh-client-store'
import { IconWarningOutlineRegular, Toast } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { InjectFace, PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { NS } from './copy.ts'
import type { ModelActionFailure } from './types.ts'

/**
 * Create the plugin-owned notice source shared by connection rows and the shell overlay.
 * @returns queued failures, their report callback and sequence-checked dismissal.
 */
export function createModelActionFeedback() {
  const notices = createSnapshotStore<readonly (ModelActionFailure & { seq: number })[]>([])
  let seq = 0
  return {
    hooks: { modelActionNotice: notices },
    reportModelFailure: (failure: ModelActionFailure): void => { notices.set([...notices.getSnapshot(), { ...failure, seq: ++seq }]) },
    dismiss: (sequence: number): void => {
      if (notices.getSnapshot()[0]?.seq === sequence) notices.set(notices.getSnapshot().slice(1))
    },
  }
}

type Props = PropsLocale<typeof NS> & InjectFace<Omit<ReturnType<typeof createModelActionFeedback>, 'reportModelFailure'>>

/**
 * Announce model test and removal failures without replacing model rows.
 * @param props - Plugin-owned notice hook, dismissal and localized copy.
 * @returns the shared toast, or nothing while no failure is pending.
 */
export function ModelActionToast({ useModelActionNotice, dismiss, t }: Props) {
  const notice = useModelActionNotice(value => value[0] ?? null)
  return notice === null ? null : <FailureToast notice={notice} dismiss={dismiss} t={t} />
}

/** One queued failure, owned by the toast that dismisses it. */
type Notice = ModelActionFailure & { seq: number }

/**
 * Announce one queued failure.
 * @param props - Queued failure, sequence-checked dismissal and localized copy.
 * @returns the keyed toast for that failure.
 */
function FailureToast({ notice, dismiss, t }: PropsLocale<typeof NS> & { notice: Notice; dismiss: (sequence: number) => void }) {
  const done = useCallback(() => { dismiss(notice.seq) }, [dismiss, notice.seq])
  return <Toast key={notice.seq} text={t(notice.operation === 'test' ? 'modelTestFailed' : 'modelRemoveFailed', { model: notice.model })}
    icon={<IconWarningOutlineRegular />} onDone={done} />
}
