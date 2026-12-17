// @vitest-environment jsdom
/** Desktop introduction navigates to the shared connection page without provider authentication. */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import type { ComponentProps } from 'react'
import { createSnapshotStore, type SnapshotStore } from '@deepseek-ai/dsh-client-store'
import { bindSnapshotSelector } from '@deepseek-ai/dsh-client-test-runtime'
import { DesktopWelcome } from '../src/client/DesktopWelcome.tsx'
import { en, zh } from '../src/client/locales.ts'

afterEach(cleanup)

type StepProps = ComponentProps<typeof DesktopWelcome>

/** Step props over one completion marker; `acknowledge` publishes it the way the registration does. */
function step(completed: SnapshotStore<boolean> = createSnapshotStore(false), overrides: Partial<StepProps> = {}) {
  const complete = vi.fn()
  const openSection = vi.fn()
  const acknowledge = vi.fn(async () => { completed.set(true) })
  const props: StepProps = {
    stepId: 'hemi-desktop-welcome', useCompleted: bindSnapshotSelector(completed), loadFailed: false,
    reload: async () => ({ enabled: true, completed: false }), complete, acknowledge, openSection,
    t: key => en[key], ...overrides,
  }
  return { complete, openSection, acknowledge, props }
}

it.each([en, zh])('offers model setup and workspace entry using localized copy', async (copy) => {
  const { complete, openSection, acknowledge, props } = step()
  render(<DesktopWelcome {...props} t={key => copy[key]} />)
  await expect(screen.getByRole('dialog').textContent + '\n').toMatchFileSnapshot(`./expected/desktop-welcome-${copy === en ? 'en' : 'zh'}.txt`)
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: copy.configureModels })) })
  expect(acknowledge).toHaveBeenCalledOnce()
  expect(complete).toHaveBeenCalledOnce()
  expect(openSection).toHaveBeenCalledExactlyOnceWith('hemi-model-access')
})

it('yields without painting when the completion marker is already recorded', () => {
  const { complete, props } = step(createSnapshotStore(true))
  render(<DesktopWelcome {...props} />)
  expect(complete).toHaveBeenCalledOnce()
  expect(screen.queryByRole('dialog')).toBeNull()
})

it('yields once when the marker is recorded while the step is mounted', async () => {
  const completed = createSnapshotStore(false)
  const { complete, props } = step(completed)
  render(<DesktopWelcome {...props} />)
  expect(screen.getByRole('dialog')).not.toBeNull()
  await act(async () => { completed.set(true) })
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(complete).toHaveBeenCalledOnce()
})

it('retains a failed save and enters the workspace after a successful retry', async () => {
  const acknowledge = vi.fn(async () => {})
  acknowledge.mockRejectedValueOnce(new Error('settings unavailable'))
  const { complete, openSection, props } = step(undefined, { acknowledge })
  render(<DesktopWelcome {...props} />)
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: en.enterWorkspace })) })
  expect(screen.getByRole('alert').textContent).toBe(en.welcomeFailed)
  expect(complete).not.toHaveBeenCalled()
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: en.enterWorkspace })) })
  expect(complete).toHaveBeenCalledOnce()
  expect(openSection).not.toHaveBeenCalled()
})

it('retries local setup reads and skips an introduction already completed elsewhere', async () => {
  const completed = createSnapshotStore(false)
  const { complete, props } = step(completed)
  let reads = 0
  const reload = vi.fn(async () => {
    reads += 1
    if (reads === 1) throw new Error('settings temporarily unavailable')
    // Mirrors the registration, which publishes a marker that its re-read finds already recorded.
    completed.set(true)
    return { enabled: true, completed: true }
  })
  render(<DesktopWelcome {...props} loadFailed reload={reload} />)
  expect(screen.getByRole('alert').textContent).toBe(en.welcomeLoadFailed)
  fireEvent.keyDown(document, { key: 'Escape' })
  expect(complete).not.toHaveBeenCalled()
  expect(reload).not.toHaveBeenCalled()
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: en.retry })) })
  expect(complete).not.toHaveBeenCalled()
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: en.retry })) })
  expect(complete).toHaveBeenCalledOnce()
})

it('keeps navigation disabled while the completion marker is being saved', async () => {
  const completed = createSnapshotStore(false)
  const { complete, props } = step(completed)
  const save = Promise.withResolvers<undefined>()
  const acknowledge = vi.fn(() => save.promise)
  render(<DesktopWelcome {...props} acknowledge={acknowledge} />)
  fireEvent.click(screen.getByRole('button', { name: en.configureModels }))
  fireEvent.click(screen.getByRole('button', { name: en.enterWorkspace }))
  fireEvent.keyDown(document, { key: 'Escape' })
  expect(acknowledge).toHaveBeenCalledOnce()
  expect(complete).not.toHaveBeenCalled()
  await act(async () => { completed.set(true); save.resolve(undefined); await save.promise })
  expect(complete).toHaveBeenCalledOnce()
})

it('yields when a retried setup read finds the introduction turned off on the Host', async () => {
  const { complete, props } = step()
  render(<DesktopWelcome {...props} loadFailed reload={async () => ({ enabled: false, completed: false })} />)
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: en.retry })) })
  expect(complete).toHaveBeenCalledOnce()
})
