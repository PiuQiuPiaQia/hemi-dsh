import PersistedSessionDataService from '@deepseek-ai/dsh-session-data-persisted'
import SessionProjectionRegistry from '@deepseek-ai/dsh-session-projection'
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Context } from '@deepseek-ai/cordis'
import AgentRegistry from '@deepseek-ai/dsh-agent'
import type { Agent } from '@deepseek-ai/dsh-agent'
import { createLiveSession } from '@deepseek-ai/dsh-agent-loop-testkit'
import { agentPresetProjectionDefinition } from '@deepseek-ai/dsh-agent-preset-registry'
import { SESSION_FORMAT_VERSION, type SessionId } from '@deepseek-ai/dsh-session'
import SessionStore from '@deepseek-ai/dsh-session-store'
// Hemi fork: these cases cover Sessions bound to an explicit execution target.
import { ExecutionTargetUnavailableError } from '@deepseek-ai/dsh-session'
import type { ExecutionProviderId, ExecutionTargetId, SessionExecutionTarget, SessionHeader } from '@deepseek-ai/dsh-session'
import { SessionAlreadyOwnedError } from '@deepseek-ai/dsh-session-persistence'
import type { SessionObservation } from '@deepseek-ai/dsh-session-query'
import TypertRegistry from '@deepseek-ai/dsh-typert-registry'
import { FsTargetKey } from '@deepseek-ai/dsh-fs'
import { LocalFileSystem } from '@deepseek-ai/dsh-fs-local'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  ApiSessionAgentController,
  ApiSessionCwdConflict,
} from '../src/agent.ts'
import { attachStoredSession, installSessionReadTestServices, mountTestPersistence, storeSession } from './test-remote.ts'
import { brandString } from '@deepseek-ai/dsh-brand'

const roots: Context[] = []

/** Session cwd roots created per test, removed after their context settles. */
const tempDirs: string[] = []

afterEach(async () => {
  await Promise.all(roots.splice(0).map(ctx => ctx.fiber.dispose()))
  for (const dir of tempDirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

async function harness(): Promise<{ ctx: Context; agents: ApiSessionAgentController }> {
  const ctx = new Context()
  roots.push(ctx)
  await ctx.plugin(TypertRegistry)
  await ctx.plugin(SessionStore)
  await ctx.plugin(PersistedSessionDataService)
  await ctx.plugin(SessionProjectionRegistry)
  await ctx.plugin(AgentRegistry)
  await mountTestPersistence(ctx)
  await installSessionReadTestServices(ctx)
  await ctx.sessionProjections.register(agentPresetProjectionDefinition)
  ctx.provide('agentDefaultModel', {
    currentSelection: () => ({ provider: 'fixture', model: 'fixture-model' }),
    saveSelection: () => Promise.resolve(),
  } as never)
  const agents = new ApiSessionAgentController(ctx)
  agents.initialize()
  return { ctx, agents }
}

function header(id: string, cwd: string | null = '/workspace'): SessionHeader {
  return {
    version: SESSION_FORMAT_VERSION,
    id: brandString<SessionId>(id),
    createdAt: 1,
    isSeeded: false,
    ...(cwd === null ? {} : { cwd }),
  }
}

/** An Agent over a Session created live on the mounted provider, which stores it. */
async function agent(ctx: Context, meta: SessionHeader): Promise<Agent> {
  const session = await createLiveSession(ctx, { id: meta.id, meta })
  return { id: meta.id, session, status: 'idle', ctx } as Agent
}

/** A retained observation of an ordinary stored Session, as the Host hands one to a resume. */
function observationOf(meta: SessionHeader): SessionObservation {
  return {
    source: 'prepared',
    header: meta,
    events: [],
    cursor: -1,
    projections: { asOfSeq: -1, values: {} },
    retain: vi.fn(),
    [Symbol.dispose]: vi.fn(),
  } as unknown as SessionObservation
}

function unpublishedAgent(ctx: Context, meta: SessionHeader): Agent {
  return {
    id: meta.id,
    session: { id: meta.id, header: meta, events: [] },
    status: 'idle',
    ctx,
  } as unknown as Agent
}

/** A reference into a remote execution environment. */
function remoteTarget(id: string): SessionExecutionTarget {
  return { provider: brandString<ExecutionProviderId>('fixture'), id: brandString<ExecutionTargetId>(id) }
}

/** A remote execution world whose filesystem answers independently of the Host filesystem. */
function remoteWorld(
  ctx: Context,
  target: SessionExecutionTarget,
  options: { readonly spellings?: ReadonlyMap<string, string>; readonly publishesFiles?: boolean; readonly failure?: Error } = {},
) {
  const label = Symbol('remote filesystem')
  const resolve = vi.fn(async (path: string) => {
    if (options.failure !== undefined) throw options.failure
    return { targetKey: FsTargetKey(options.spellings?.get(path) ?? path), displayPath: path }
  })
  if (options.publishesFiles !== false) {
    // As with the local provider, the process path is the resolved identity rather than the requested spelling.
    ctx.isolate('fs', label).provide('fs', { resolve, processPath: (value: { targetKey: string }) => value.targetKey } as never)
  }
  const close = vi.fn(async () => {})
  const acquire = vi.fn(async () => ({ realm: Symbol('remote'), signal: new AbortController().signal,
    bind: (base: Context) => base.isolate('fs', label), close }))
  ctx.sessions.registerExecutionProvider(target.provider, { acquire })
  return { resolve, close, acquire }
}

/** Creation that publishes a blank Agent whose header records exactly what the controller passed. */
function createRecording(ctx: Context, during?: () => void) {
  return vi.spyOn(ctx.agents, 'create').mockImplementation(async (options) => {
    during?.()
    const { cwd, executionTarget } = options.meta ?? {}
    return {
      agent: unpublishedAgent(ctx, { ...header(String(options.sessionId), cwd ?? null),
        ...executionTarget === undefined ? {} : { executionTarget } }),
      dispose: async () => {},
    }
  })
}

describe('ApiSession identity failures', () => {
  it('describes cwd conflicts with and without a recorded cwd', () => {
    expect(new ApiSessionCwdConflict(brandString<SessionId>('missing-cwd'), '/wanted', undefined).message)
      .toContain('records no cwd')
    expect(new ApiSessionCwdConflict(brandString<SessionId>('wrong-cwd'), '/wanted', '/existing').message)
      .toContain('belongs to "/existing"')
  })
})

describe('ApiSession Agent lookup and recovery', () => {
  it('resumes directly from a retained observation and rejects an invalid observed header', async () => {
    const { ctx, agents } = await harness()
    const meta = header('observed-resume')
    const resumed = unpublishedAgent(ctx, meta)
    const resume = vi.spyOn(ctx.agents, 'resume').mockResolvedValue({
      agent: resumed,
      dispose: () => Promise.resolve(),
    })
    const observed = observationOf(meta)

    await expect(agents.resolveObservedAgent(observed)).resolves.toEqual({ agent: resumed })
    expect(resume).toHaveBeenCalledWith(expect.objectContaining({ resumeSessionId: meta.id }))

    const invalid = {
      ...observed,
      header: header('observed-without-cwd', null),
    } as SessionObservation
    await expect(agents.resolveObservedAgent(invalid)).resolves.toMatchObject({
      error: { code: 'session/not-found' },
    })
  })

  it('projects live Agent contexts and maps missing cold identities through Typert lookup failures', async () => {
    const { ctx } = await harness()
    const live = await agent(ctx, header('live'))
    await ctx.agents.register(live)
    const host = ctx.typert.contexts.getHost('agent')
    if (host === undefined) throw new Error('Agent Context resolver was not registered')

    await expect(host.resolve(live.id)).resolves.toBe(live.ctx)
    await expect(host.resolve(brandString<SessionId>('missing'))).rejects.toMatchObject({ code: 'session/not-found' })
  })

  it('returns raced ordinary Agents and ownership failures after resume throws', async () => {
    const ordinary = await harness()
    const ordinaryMeta = await storeSession(ordinary.ctx, header('ordinary-race'))
    // The raced winner publishes the stored log live, as another resume of the same Session would.
    vi.spyOn(ordinary.ctx.agents, 'resume').mockImplementation(async () => {
      const session = await attachStoredSession(ordinary.ctx, ordinaryMeta.id)
      await ordinary.ctx.agents.register({ id: session.id, session, status: 'idle', ctx: ordinary.ctx } as Agent)
      throw new Error('raced publication')
    })
    const resolved = await ordinary.agents.resolveAgent(ordinaryMeta.id)
    expect(resolved).toEqual({ agent: ordinary.ctx.agents.get(ordinaryMeta.id) })

    // A retained observation of an ordinary Session races with a subagent child created under its id.
    const child = await harness()
    const childMeta = header('child-race')
    vi.spyOn(child.ctx.agents, 'resume').mockImplementation(async () => {
      await agent(child.ctx, { ...childMeta, parentSession: brandString<SessionId>('parent'), origin: 'subagent' })
      throw new Error('raced child publication')
    })
    await expect(child.agents.resolveObservedAgent(observationOf(childMeta))).resolves.toMatchObject({
      error: { code: 'session/agent-busy' },
    })
  })

  it('reports not-found and ordinary resume failures without fabricating an Agent', async () => {
    const missing = await harness()
    await expect(missing.agents.resolveAgent(brandString<SessionId>('missing'))).resolves.toMatchObject({
      error: { code: 'session/not-found' },
    })

    const failed = await harness()
    const meta = await storeSession(failed.ctx, header('failed'))
    vi.spyOn(failed.ctx.agents, 'resume').mockRejectedValue(new Error('factory unavailable'))
    await expect(failed.agents.resolveAgent(meta.id)).resolves.toMatchObject({
      error: { code: 'gateway/internal', message: expect.stringContaining('factory unavailable') as string },
    })
  })

  it('identifies a held Session writer without classifying other resume failures as contention', async () => {
    const { ctx, agents } = await harness()
    const meta = await storeSession(ctx, header('owned-session'))
    const resume = vi.spyOn(ctx.agents, 'resume').mockRejectedValue(new SessionAlreadyOwnedError(meta.id))
    await expect(agents.resolveAgent(meta.id)).resolves.toMatchObject({
      error: { code: 'session/writer-held', details: { sessionId: meta.id } },
    })
    resume.mockRejectedValue(Object.assign(new Error('another module copy'), { name: 'SessionAlreadyOwnedError' }))
    await expect(agents.resolveAgent(meta.id)).resolves.toMatchObject({
      error: { code: 'session/writer-held', details: { sessionId: meta.id } },
    })
    resume.mockRejectedValue(new Error('unrelated failure'))
    await expect(agents.resolveAgent(meta.id)).resolves.toMatchObject({
      error: { code: 'gateway/internal' },
    })
  })

  it('retains resume diagnostics for a Session the backend stores', async () => {
    const { ctx, agents } = await harness()
    const meta = header('stored-resume')
    await createLiveSession(ctx, { id: meta.id, meta })
    vi.spyOn(ctx.agents, 'resume').mockRejectedValue(new Error('factory unavailable'))
    await expect(agents.resolveAgent(meta.id)).resolves.toMatchObject({
      error: { code: 'gateway/internal', message: expect.stringContaining('factory unavailable') as string },
    })
  })

  it('requires projected observations before activation', async () => {
    const { agents } = await harness()
    const meta = header('unprojected-observation')
    const observed = {
      source: 'prepared',
      header: meta,
      events: [],
      cursor: -1,
      retain: vi.fn(),
      [Symbol.dispose]: vi.fn(),
    } as unknown as SessionObservation

    expect(() => agents.presetForObservation(observed)).toThrow(
      'Agent activation requires a projected Session observation',
    )
  })
})

describe('ApiSession creation', () => {
  it('passes the explicit target to creation without creating its remote path on the Host', async () => {
    const { ctx, agents } = await harness()
    const root = mkdtempSync(join(tmpdir(), 'dsh-targeted-session-'))
    tempDirs.push(root)
    const cwd = join(root, 'remote-path-must-not-be-created')
    const executionTarget = remoteTarget('remote-directory')
    const world = remoteWorld(ctx, executionTarget)
    // The Agent's own acquisition joins the directory lease; an execution instance is not started twice.
    const create = createRecording(ctx, () => { expect(world.close).not.toHaveBeenCalled() })
    await agents.createSession({ cwd, executionTarget, reusable: () => true })
    expect(create.mock.calls[0]?.[0].meta).toEqual({ cwd, executionTarget })
    expect(world.acquire).toHaveBeenCalledTimes(1)
    expect(world.close).toHaveBeenCalledTimes(1)
    expect(existsSync(cwd)).toBe(false)
  })

  it('records a targeted directory as its execution filesystem spells it and never asks the Host filesystem', async () => {
    const { ctx, agents } = await harness()
    const root = mkdtempSync(join(tmpdir(), 'dsh-targeted-cwd-'))
    tempDirs.push(root)
    await ctx.plugin(LocalFileSystem, { cwd: root })
    // macOS answers this Host spelling with `/System/Volumes/Data/home`, which no remote machine has.
    const requested = join(root, 'home')
    const hostResolve = vi.spyOn(ctx.fs, 'resolve')
    const executionTarget = remoteTarget('remote-directory')
    const world = remoteWorld(ctx, executionTarget)
    const create = createRecording(ctx)
    await agents.createSession({ cwd: requested, executionTarget, reusable: () => true })
    expect(create.mock.calls[0]?.[0].meta).toEqual({ cwd: requested, executionTarget })
    expect(world.resolve).toHaveBeenCalledWith(requested, expect.anything())
    expect(hostResolve).not.toHaveBeenCalled()
    expect(existsSync(requested)).toBe(false)
  })

  it('records the canonical spelling a targeted directory has in its execution filesystem', async () => {
    const { ctx, agents } = await harness()
    const executionTarget = remoteTarget('remote-directory')
    remoteWorld(ctx, executionTarget, { spellings: new Map([['/srv/link', '/srv/real']]) })
    const create = createRecording(ctx)
    const sessionId = brandString<SessionId>('targeted-named')
    await agents.createSession({ sessionId, cwd: '/srv/link', executionTarget, reusable: () => true })
    expect(create.mock.calls[0]?.[0].meta).toEqual({ cwd: '/srv/real', executionTarget })
  })

  it('names a targeted blank Session again only by its recorded directory spelling', async () => {
    const { ctx, agents } = await harness()
    const root = mkdtempSync(join(tmpdir(), 'dsh-targeted-reuse-'))
    tempDirs.push(root)
    await ctx.plugin(LocalFileSystem, { cwd: root })
    const executionTarget = remoteTarget('remote-directory')
    const existing = await agent(ctx, { ...header('targeted-blank', '/srv/real'), executionTarget })
    vi.spyOn(ctx.agents, 'get').mockReturnValue(existing)
    const create = createRecording(ctx)
    const hostResolve = vi.spyOn(ctx.fs, 'resolve')
    await expect(agents.createSession({ sessionId: existing.id, cwd: '/srv/real', executionTarget, reusable: () => true }))
      .resolves.toMatchObject({ agent: { id: existing.id } })
    // Another spelling is a conflict even where a Host filesystem would canonicalize it to the recorded directory.
    await expect(agents.createSession({ sessionId: existing.id, cwd: '/srv/alias', executionTarget, reusable: () => true }))
      .rejects.toBeInstanceOf(ApiSessionCwdConflict)
    expect(create).not.toHaveBeenCalled()
    expect(hostResolve).not.toHaveBeenCalled()
  })

  it('rejects a targeted Session whose execution environment publishes no filesystem, after releasing its lease', async () => {
    const { ctx, agents } = await harness()
    const executionTarget = remoteTarget('remote-directory')
    const world = remoteWorld(ctx, executionTarget, { publishesFiles: false })
    const create = createRecording(ctx)
    await expect(agents.createSession({ cwd: '/srv/project', executionTarget, reusable: () => true }))
      .rejects.toBeInstanceOf(ExecutionTargetUnavailableError)
    expect(create).not.toHaveBeenCalled()
    expect(world.close).toHaveBeenCalledTimes(1)
  })

  it('releases the directory lease when the execution filesystem cannot resolve the directory', async () => {
    const { ctx, agents } = await harness()
    const executionTarget = remoteTarget('remote-directory')
    const failure = new Error('remote resolve failed')
    const world = remoteWorld(ctx, executionTarget, { failure })
    const create = createRecording(ctx)
    await expect(agents.createSession({ cwd: '/srv/project', executionTarget, reusable: () => true }))
      .rejects.toBe(failure)
    expect(create).not.toHaveBeenCalled()
    expect(world.close).toHaveBeenCalledTimes(1)
  })

  it('refuses reuse across execution targets even when both headers name the same path', async () => {
    const { ctx, agents } = await harness()
    const provider = brandString<ExecutionProviderId>('fixture')
    const first = { provider, id: brandString<ExecutionTargetId>('first') }
    const second = { provider, id: brandString<ExecutionTargetId>('second') }
    const existing = await agent(ctx, { ...header('target-conflict'), executionTarget: first })
    vi.spyOn(ctx.agents, 'get').mockReturnValue(existing)
    const create = vi.spyOn(ctx.agents, 'create')
    await expect(agents.createSession({ sessionId: existing.id, cwd: '/workspace', executionTarget: second, reusable: () => true }))
      .rejects.toMatchObject({ code: 'session/conflict' })
    expect(create).not.toHaveBeenCalled()
  })

  it('rejects a resume that subagent routing adopts before publication', async () => {
    const child = await harness()
    const childMeta = header('resume-child-race')
    // The preset resolution of a retained observation overlaps with a subagent child created under its id.
    child.ctx.provide('agentPresets', {
      resolve: async () => {
        await agent(child.ctx, { ...childMeta, parentSession: brandString<SessionId>('parent'), origin: 'subagent' })
        return Promise.resolve({ id: 'standard' })
      },
      mount: () => Promise.resolve(),
    } as never)
    await expect(child.agents.resolveObservedAgent(observationOf(childMeta))).resolves.toMatchObject({
      error: { code: 'session/agent-busy' },
    })
  })

  it('surfaces directory creation failure', async () => {
    const { agents } = await harness()
    const parent = mkdtempSync(join(tmpdir(), 'dsh-session-controller-file-'))
    tempDirs.push(parent)
    const file = join(parent, 'file')
    writeFileSync(file, 'not a directory')
    await expect(agents.createSession({ cwd: join(file, 'child'), reusable: () => true }))
      .rejects.toThrow('failed to ensure project directory')
  })
})
