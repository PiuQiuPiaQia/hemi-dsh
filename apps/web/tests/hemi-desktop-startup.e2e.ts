/** Provider-neutral Desktop composition remains usable with the DeepSeek account plugins absent. */
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium, type Browser, type Page } from 'playwright'
import { expect, it, onTestFinished } from 'vitest'
import type { SessionRequestId } from '@deepseek-ai/dsh-api-session-controller/types'
import type {} from '@deepseek-ai/dsh-api-settings-controller'
import { LlmAdapter } from '@deepseek-ai/dsh-llm'
import type { GenerateOptions, StreamChunk } from '@deepseek-ai/dsh-llm'
import type {} from '@deepseek-ai/dsh-hemi-model-settings'
import { captureStableAria, compareOrRefreshGolden, launchWebScaffold, webSnapshotMode, type WebScaffold } from './scaffold.ts'
import { connectFreshWorkspaceZh, ZH_BROWSER_LOCALE } from './support.ts'

const WELCOME_DIALOG = '欢迎使用 Hemi'
const FIRST_REPLY = 'WELCOME_FIRST_REPLY'

/** The Desktop composition without any DeepSeek account service, as an overlay over the shipped Web profile. */
async function writeDesktopPatch(scratch: string): Promise<string> {
  const patch = join(scratch, 'desktop.patch.yml')
  await writeFile(patch, [
    '- id: hemi-model-settings\n  disabled: false\n  config:\n    desktopStartup: true',
    ...['hemi-model-settings-ui', 'hemi-model-access', 'hemi-model-access-ui'].map(id => `- id: ${id}\n  disabled: false`),
    '- id: system-prompt\n  config:\n    includeHarnessIdentity: false',
    '- id: agent-default-model\n  config:\n    provider: null\n    model: null',
    ...['deepseek-account', 'account-controller', 'ui-settings-account', 'llm-deepseek-account'].map(id => `- id: ${id}\n  disabled: true`),
    '- id: ui-settings-models\n  config:\n    credentialOnboarding: false\n    showSettingsSection: false',
  ].join('\n') + '\n')
  return patch
}

/** A keyless provider whose every request answers with one fixed text reply. */
function fixedReplyAdapter(provider: string): LlmAdapter {
  return new class extends LlmAdapter {
    override providerInfo(id: string) { return { id, name: 'Welcome test provider' } }
    override async listModels() { return [{ provider, id: 'local-model', name: 'Local model' }] }
    override async resolveModel(id: string, model: string) { return { provider: id, id: model, name: 'Local model' } }
    override async *stream(_options: GenerateOptions): AsyncIterable<StreamChunk> {
      yield { type: 'block-start', index: 0, blockType: 'text' }
      yield { type: 'text-delta', index: 0, text: FIRST_REPLY }
      yield { type: 'block-end', index: 0, block: { type: 'text', text: FIRST_REPLY } }
      yield { type: 'finish', reason: { kind: 'stop' } }
    }
  }()
}

/**
 * Open a fresh Desktop profile in the Chinese browser locale and wait for its introduction.
 * @param browser - Playwright browser.
 * @param scaffold - Running Web scaffold.
 * @param beforeLoad - Attaches page listeners that must observe the first load.
 * @returns the page with its first-run introduction visible, and the uncaught exceptions it recorded.
 */
async function openDesktopPage(browser: Browser, scaffold: WebScaffold, beforeLoad: (page: Page) => void = () => {}) {
  const page = await browser.newPage({ locale: ZH_BROWSER_LOCALE })
  await page.addInitScript('globalThis.dshDesktop = { protocolVersion: 1 }')
  const errors: Error[] = []
  page.on('pageerror', error => errors.push(error))
  beforeLoad(page)
  await page.goto(scaffold.authenticatedUrl, { waitUntil: 'load' })
  const welcome = page.getByRole('dialog', { name: WELCOME_DIALOG, exact: true })
  await welcome.waitFor({ timeout: 30_000 })
  return { page, errors, welcome }
}

/** Resolve two animation frames later, after the render passes queued by the preceding transition have committed. */
function settleFrames(page: Page): Promise<void> {
  return page.evaluate(() => new Promise<void>((resolve) => {
    requestAnimationFrame(() => { requestAnimationFrame(() => { resolve() }) })
  }))
}

it('opens the generic introduction and connection settings without a DeepSeek account service', async () => {
  const scratch = await mkdtemp(join(tmpdir(), 'hemi-desktop-startup-'))
  onTestFinished(() => rm(scratch, { recursive: true, force: true }))
  const patch = await writeDesktopPatch(scratch)
  const scaffold = await launchWebScaffold({ developerTools: false, extraOverlayPath: patch, deepSeekMissingCredential: true })
  onTestFinished(() => scaffold.close())
  expect(scaffold.ctx.get('deepseekAccount')).toBeUndefined()
  const entryIds = [...scaffold.ctx.loader.entries()].map(entry => entry.options.id)
  expect(entryIds).not.toContain('hemi-mobile-access')
  expect(entryIds).not.toContain('hemi-mobile-access-ui')
  expect(scaffold.ctx.agentDefaultModel.currentSelection()).toBeUndefined()
  const browser = await chromium.launch()
  onTestFinished(() => browser.close())
  const accountRequests: string[] = []
  const { page, errors, welcome } = await openDesktopPage(browser, scaffold, (opened) => {
    opened.on('request', (request) => { if (new URL(request.url()).pathname.startsWith('/api/account/')) accountRequests.push(request.url()) })
  })
  expect(await welcome.getByRole('button', { name: '配置模型', exact: true }).count()).toBe(1)
  expect(await welcome.getByRole('button', { name: '进入工作区', exact: true }).count()).toBe(1)
  expect(await welcome.getByText('DeepSeek', { exact: true }).count()).toBe(0)
  const golden = fileURLToPath(new URL('./expected/hemi-desktop-startup/welcome.expected.md', import.meta.url))
  await mkdir(join(golden, '..'), { recursive: true })
  await compareOrRefreshGolden(golden, await captureStableAria(page, `[role="dialog"][aria-label="${WELCOME_DIALOG}"]`, scaffold.workspaceCwd), webSnapshotMode())
  await mkdir('.artifacts/hemi-desktop-neutral', { recursive: true })
  const viewports = [{ width: 1280, height: 820 }, { width: 1024, height: 660 }, { width: 600, height: 600 }, { width: 360, height: 640 }]
  for (const viewport of viewports) {
    await page.setViewportSize(viewport)
    expect(await welcome.boundingBox()).toEqual({ x: 0, y: 0, ...viewport })
    const configure = await welcome.getByRole('button', { name: '配置模型', exact: true }).boundingBox()
    const enter = await welcome.getByRole('button', { name: '进入工作区', exact: true }).boundingBox()
    expect(configure).toMatchObject({ width: 240, height: 44 })
    expect(enter).toMatchObject({ x: configure!.x, width: 240, height: 44, y: configure!.y + 60 })
    expect(enter!.y + enter!.height).toBeLessThan(viewport.height)
    expect(await welcome.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true)
    await page.screenshot({ path: `.artifacts/hemi-desktop-neutral/welcome-${viewport.width}.png`, animations: 'disabled' })
  }
  await page.setViewportSize({ width: 1280, height: 820 })
  await page.emulateMedia({ colorScheme: 'dark' })
  await expect.poll(() => page.evaluate(() => document.body.hasAttribute('data-ds-dark-theme'))).toBe(true)
  await page.screenshot({ path: '.artifacts/hemi-desktop-neutral/welcome-dark.png', animations: 'disabled' })
  await welcome.getByRole('button', { name: '配置模型', exact: true }).click()
  const settings = page.getByRole('dialog', { name: '设置', exact: true })
  await settings.waitFor()
  const connections = settings.getByRole('region', { name: '模型接入', exact: true })
  await connections.getByRole('region', { name: 'ChatGPT Codex', exact: true }).waitFor()
  expect(await settings.getByRole('button', { name: '手机连接', exact: true }).count()).toBe(0)
  expect(await settings.getByRole('region', { name: '手机连接', exact: true }).count()).toBe(0)
  const navigationGolden = fileURLToPath(new URL('./expected/hemi-desktop-startup/navigation.expected.md', import.meta.url))
  await compareOrRefreshGolden(navigationGolden,
    await captureStableAria(page, '[data-shortcut-modal="settings"] nav', scaffold.workspaceCwd), webSnapshotMode())
  await page.emulateMedia({ colorScheme: 'light' })
  await expect.poll(() => page.evaluate(() => document.body.hasAttribute('data-ds-dark-theme'))).toBe(false)
  await page.screenshot({ path: '.artifacts/hemi-desktop-neutral/settings-light.png', animations: 'disabled' })
  await page.emulateMedia({ colorScheme: 'dark' })
  await expect.poll(() => page.evaluate(() => document.body.hasAttribute('data-ds-dark-theme'))).toBe(true)
  await page.screenshot({ path: '.artifacts/hemi-desktop-neutral/settings-dark.png', animations: 'disabled' })
  expect(await connections.getByRole('region', { name: 'DeepSeek', exact: true }).count()).toBe(0)
  expect(scaffold.ctx.hemiModelSettings.desktopWelcome()).toEqual({ enabled: true, completed: true })
  const created = await scaffold.ctx.sessionController.create({})
  const catalog = await scaffold.ctx.modelController.catalog()
  expect(catalog.default).toBeNull()
  const admitted: string[] = []
  const stopObserving = scaffold.ctx.on('session/event', (session, event) => {
    if (session.id === created.sessionId && event.type === 'user/message') admitted.push(event.type)
  })
  onTestFinished(() => { stopObserving() })
  await expect(scaffold.ctx.sessionController.prompt({
    sessionId: created.sessionId, requestId: 'unconfigured-desktop-prompt' as SessionRequestId, mode: 'queue',
    content: [{ type: 'text', text: 'This prompt must not be sent to any provider' }],
  }, new AbortController().signal)).rejects.toMatchObject({ code: 'session/model-not-selected' })
  expect(admitted).toEqual([])
  const twin = await scaffold.ctx.sessionController.create({})
  scaffold.ctx.effect(() => scaffold.ctx.llm.registerAdapter(['neutral-test'], new class extends LlmAdapter {
    override providerInfo(provider: string) { return { id: provider, name: 'Neutral test provider' } }
    override async listModels() { return [{ provider: 'neutral-test', id: 'local-model', name: 'Local model' }] }
    override async resolveModel(provider: string, model: string) { return { provider, id: model, name: 'Local model' } }
    override async *stream(_options: GenerateOptions): AsyncIterable<StreamChunk> { throw new Error('No model request is expected in setup') }
  }()))
  await scaffold.ctx.sessionController.selectModel({ sessionId: created.sessionId, provider: 'neutral-test', model: 'local-model' })
  await expect.poll(() => scaffold.ctx.agentDefaultModel.currentSelection()).toMatchObject({ provider: 'neutral-test', model: 'local-model' })
  expect(scaffold.ctx.agents.get(twin.sessionId)!.model.current()).toMatchObject({ provider: 'neutral-test', model: 'local-model' })

  expect(accountRequests).toEqual([])
  await page.reload({ waitUntil: 'load' })
  await page.getByRole('button', { name: '设置', exact: true }).waitFor()
  await page.getByRole('button', { name: '设置', exact: true }).click()
  await page.getByRole('dialog', { name: '设置', exact: true }).waitFor()
  expect(await page.getByRole('dialog', { name: WELCOME_DIALOG, exact: true }).count()).toBe(0)
  expect(errors).toEqual([])
})

it('keeps a completed introduction closed when a new Session opens in the same run', async () => {
  const scratch = await mkdtemp(join(tmpdir(), 'hemi-desktop-welcome-'))
  onTestFinished(() => rm(scratch, { recursive: true, force: true }))
  const patch = await writeDesktopPatch(scratch)
  const scaffold = await launchWebScaffold({ developerTools: false, extraOverlayPath: patch, deepSeekMissingCredential: true })
  onTestFinished(() => scaffold.close())
  const browser = await chromium.launch()
  onTestFinished(() => browser.close())
  const { page, errors, welcome } = await openDesktopPage(browser, scaffold)
  await welcome.getByRole('button', { name: '进入工作区', exact: true }).click()
  await welcome.waitFor({ state: 'detached' })
  expect(scaffold.ctx.hemiModelSettings.desktopWelcome()).toEqual({ enabled: true, completed: true })
  // One admitted prompt takes the main Session out of its blank state.
  scaffold.ctx.effect(() => scaffold.ctx.llm.registerAdapter(['welcome-test'], fixedReplyAdapter('welcome-test')))
  const holder = await scaffold.ctx.sessionController.create({})
  await scaffold.ctx.sessionController.selectModel({ sessionId: holder.sessionId, provider: 'welcome-test', model: 'local-model' })
  await expect.poll(() => scaffold.ctx.agentDefaultModel.currentSelection()).toMatchObject({ provider: 'welcome-test', model: 'local-model' })
  await connectFreshWorkspaceZh(page, scaffold.workspaceCwd)
  const composer = page.locator('[data-composer-input]')
  await composer.and(page.locator('[contenteditable="true"]')).waitFor()
  await composer.click()
  await page.keyboard.type('WELCOME_FIRST_PROMPT')
  await page.keyboard.press('Enter')
  await page.getByText(FIRST_REPLY, { exact: true }).first().waitFor({ timeout: 30_000 })
  // A new Session is blank again. The coordinator remounts the registered introduction step there, and the
  // step must yield from its completion marker instead of taking the viewport a second time.
  await page.getByRole('button', { name: '新建会话', exact: true }).filter({ hasText: '新会话' }).click()
  await expect.poll(() => page.getByText(FIRST_REPLY, { exact: true }).count(), { timeout: 15_000 }).toBe(0)
  await composer.and(page.locator('[contenteditable="true"]')).waitFor()
  await settleFrames(page)
  expect(await page.getByRole('dialog', { name: WELCOME_DIALOG, exact: true }).count()).toBe(0)
  expect(scaffold.ctx.hemiModelSettings.desktopWelcome()).toEqual({ enabled: true, completed: true })
  expect(errors).toEqual([])
})
