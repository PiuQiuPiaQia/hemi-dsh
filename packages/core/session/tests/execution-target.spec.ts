import { Context } from '@deepseek-ai/cordis'
import { brandString } from '@deepseek-ai/dsh-brand'
import { expect, it, onTestFinished } from 'vitest'
import { createUnpublishedSession, MemorySessionDataService } from '@deepseek-ai/dsh-agent-loop-testkit'
import { buildForkCreation } from '@deepseek-ai/dsh-session-data'
import SessionStore from '@deepseek-ai/dsh-session-store'
import { isSessionExecutionTarget, SESSION_FORMAT_VERSION, type SessionId } from '../src/index.ts'
import type { ExecutionProviderId, ExecutionTargetId, SessionHeader } from '../src/types.ts'

const target = () => ({ provider: brandString<ExecutionProviderId>('ssh'), id: brandString<ExecutionTargetId>('folder-1') })
const header = (id: SessionId = brandString<SessionId>('execution-target')): SessionHeader => ({
  id, version: SESSION_FORMAT_VERSION, createdAt: 1, isSeeded: false, cwd: '/project', executionTarget: target(),
})

/** A Context whose Memory-backed `sessionData` serves unpublished Session fixtures. */
async function memoryFixture(): Promise<Context> {
  const ctx = new Context()
  onTestFinished(() => ctx.fiber.dispose())
  await ctx.plugin(MemorySessionDataService)
  return ctx
}

it('keeps local Sessions free of an execution override and additional events', async () => {
  const session = await createUnpublishedSession(await memoryFixture(), { id: brandString<SessionId>('local') })
  expect(session.header.executionTarget).toBeUndefined()
  expect(session.seq).toBe(0)
})

it('snapshots and freezes the explicit target without deriving it from a directory or preset', async () => {
  const source = header()
  const session = await createUnpublishedSession(await memoryFixture(), { id: source.id, header: source })
  expect(session.header.executionTarget).toEqual(source.executionTarget)
  expect(session.header.executionTarget).not.toBe(source.executionTarget)
  expect(Object.isFrozen(session.header.executionTarget)).toBe(true)
  expect(session.seq).toBe(0)
  const other = await createUnpublishedSession(await memoryFixture(), {
    id: brandString<SessionId>('other'),
    header: { ...source, id: brandString<SessionId>('other'), executionTarget: {
      ...target(), id: brandString<ExecutionTargetId>('folder-2'),
    } },
  })
  expect(other.header.cwd).toBe(session.header.cwd)
  expect(other.header.executionTarget).not.toEqual(session.header.executionTarget)
})

it('preserves execution identity through store preparation and ordinary forks', async () => {
  const ctx = new Context()
  onTestFinished(() => ctx.fiber.dispose())
  await ctx.plugin(SessionStore)
  await ctx.plugin(MemorySessionDataService)
  const sessionData = ctx.get('sessionData')
  if (!(sessionData instanceof MemorySessionDataService)) throw new Error('fixture requires MemorySessionDataService')
  const parentData = await sessionData.create(brandString<SessionId>('remote-parent'), { cwd: '/project', executionTarget: target() })
  const parent = ctx.sessions.prepare(parentData, { mode: 'create' })
  ctx.sessions.enter(parent)
  ctx.sessions.announce(parent)
  parent.append('turn/start', { turn: 1 })
  // An ordinary fork runs through the fork owner, whose child header carries the execution identity.
  const { header: childHeader, options: childCreation } = buildForkCreation(
    parentData, brandString<SessionId>('remote-child'), { at: parentData.snapshotEvents().at(-1)!.seq },
  )
  const child = ctx.sessions.prepare(await sessionData.create(childHeader, childCreation), { mode: 'create' })
  expect(child.header.executionTarget).toEqual(parent.header.executionTarget)
  expect(child.header.executionTarget).not.toBe(parent.header.executionTarget)
  expect(child.header.cwd).toBe('/project')
})

it.each([null, {}, [], { provider: '', id: 'x' }, { provider: 'ssh', id: '' },
  { provider: 'ssh', id: 'x', host: 'other' }, { provider: 'ssh', id: '\n' },
  { provider: 'ssh', id: 'x'.repeat(513) }, { provider: 1, id: 'x' },
])('rejects incomplete or ambiguous execution identities at the JSON boundary: %j', (value) => {
  expect(isSessionExecutionTarget(value)).toBe(false)
})

it('accepts the complete bounded opaque reference', () => {
  expect(isSessionExecutionTarget(target())).toBe(true)
  expect(isSessionExecutionTarget({ provider: 'x'.repeat(512), id: 'x'.repeat(512) })).toBe(true)
})
