import { existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { resolveDesktopPaths } from '../src/paths.ts'
import { createPluginProfile, DesktopProjectManager } from '../src/project-manager.ts'
// Hemi fork: the preinstalled-plugin cases load the composed profile and seed the runtime with real package directories.
import { loadProfileDirectory, readProfileManifest, writeProfileManifest, readProfilePlugins } from '@deepseek-ai/dsh-app-boot'
import { runtimeFixture, writePackage } from './runtime-fixture.ts'

// Hemi fork: record whether the disabled-intent marker was already on the manifest when each sanitize entered.
const sanitizeCheckpoints = vi.hoisted(() => ({ markedAtEntry: [] as boolean[] }))
interface DesktopManifest {
  dependencies: Record<string, string>
  dsh: { profile: { bundles: string[] } }
  hemiDesktop?: { preinstalledBundles?: string[] }
  userTuning?: unknown
}
vi.mock('@deepseek-ai/dsh-app-boot', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@deepseek-ai/dsh-app-boot')>()
  return {
    ...actual,
    sanitizeProfile: (binName: string, profileDir: string, bundles: readonly string[]) => {
      let marked = false
      try {
        marked = (JSON.parse(readFileSync(join(profileDir, 'package.json'), 'utf8')) as DesktopManifest)
          .hemiDesktop?.preinstalledBundles !== undefined
      } catch {
        marked = false
      }
      sanitizeCheckpoints.markedAtEntry.push(marked)
      return actual.sanitizeProfile(binName, profileDir, bundles)
    },
  }
})

const roots: string[] = []
function temporaryRoot(): string {
  const root = mkdtempSync(join(tmpdir(), 'dsh-desktop-test-'))
  roots.push(root)
  return root
}
function seedPlugin(manager: DesktopProjectManager): void {
  const path = join(manager.paths.profile, 'package.json')
  const manifest = JSON.parse(readFileSync(path, 'utf8')) as {
    dependencies: Record<string, string>
    dsh: { profile: { bundles: string[] } }
  }
  manifest.dependencies.plugin = '1.0.0'
  manifest.dsh.profile.bundles.push('plugin')
  writeFileSync(path, JSON.stringify(manifest))
  const directory = join(manager.paths.profile, 'node_modules/plugin')
  mkdirSync(directory, { recursive: true })
  writeFileSync(join(directory, 'package.json'), JSON.stringify({ name: 'plugin', version: '1.0.0', dsh: { bundle: { patch: 'bundle.yml' } } }))
  writeFileSync(join(directory, 'bundle.yml'), '[]\n')
}
function plugins(manager: DesktopProjectManager) {
  return readProfilePlugins({ binName: 'dsh', profileDir: manager.paths.profile,
    installAnchor: join(manager.runtime.dsh, 'node_modules/@deepseek-ai/dsh/package.json') }).dependencies
    .map(({ name, version, enabled }) => ({ name, version, enabled }))
}
function setup(): { root: string; manager: DesktopProjectManager } {
  const root = temporaryRoot()
  const dsh = join(root, 'resources', 'dsh')
  runtimeFixture(dsh)
  return { root, manager: new DesktopProjectManager(resolveDesktopPaths(join(root, '.dsh')), { dsh }) }
}
afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true })
})

describe('desktop external plugin profile', () => {
  it('preserves installed packages, profile state, and the lockfile when preparing a launch', async () => {
    const { manager } = setup()
    await manager.applyRelease()
    seedPlugin(manager)
    const profile = manager.paths.profile
    const name = '@deepseek-ai/dsh-web-app'
    const path = join(profile, 'node_modules', name)
    mkdirSync(path, { recursive: true })
    writeFileSync(join(path, 'package.json'), JSON.stringify({ name, version: '1.0.0' }))
    const manifestPath = join(profile, 'package.json')
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as { dependencies: Record<string, string> }
    manifest.dependencies[name] = '1.0.0'
    writeFileSync(manifestPath, JSON.stringify(manifest))
    writeFileSync(join(profile, 'desktop-runtime-state.json'), JSON.stringify({ links: [] }))
    writeFileSync(join(profile, 'pnpm-lock.yaml'), 'lockfileVersion: 9.0\n')
    const files = [
      'package.json',
      'pnpm-workspace.yaml',
      'desktop-runtime-state.json',
      'pnpm-lock.yaml',
      `node_modules/${name}/package.json`,
      'node_modules/plugin/package.json',
      'node_modules/plugin/bundle.yml',
    ]
    const before = files.map(file => readFileSync(join(profile, file), 'utf8'))

    await expect(manager.applyRelease()).resolves.toBeUndefined()

    expect(files.map(file => readFileSync(join(profile, file), 'utf8'))).toEqual(before)
    expect(lstatSync(path).isDirectory()).toBe(true)
    expect(lstatSync(join(profile, 'node_modules/plugin')).isDirectory()).toBe(true)
  })
  it('reuses plugin files without scanning manifests and can disable them', async () => {
    const { manager } = setup()
    await manager.applyRelease()
    seedPlugin(manager)
    const manifest = join(manager.paths.profile, 'node_modules/plugin/package.json')
    writeFileSync(manifest, '{broken')
    await expect(manager.applyRelease()).resolves.toBeUndefined()
    await manager.disableAllPlugins()
    await expect(manager.applyRelease()).resolves.toBeUndefined()
    expect(readFileSync(manifest, 'utf8')).toBe('{broken')
  })

  it('disables every third-party bundle without reading a broken plugin patch declaration', async () => {
    const { manager } = setup()
    await manager.applyRelease()
    seedPlugin(manager)
    const patch = join(manager.paths.profile, 'node_modules/plugin/bundle.yml')
    unlinkSync(patch)
    await manager.disableAllPlugins()
    expect((JSON.parse(readFileSync(join(manager.paths.profile, 'package.json'), 'utf8')) as {
      dsh: { profile: { bundles: string[] } }
    }).dsh.profile.bundles).not.toContain('plugin')
    expect(existsSync(join(manager.paths.profile, 'node_modules/plugin/package.json'))).toBe(true)
    await expect(manager.applyRelease()).resolves.toBeUndefined()
  })

  it('disables plugins before runtime initialization and backs up the patch while preserving package files', async () => {
    const { manager } = setup()
    await manager.applyRelease()
    seedPlugin(manager)
    const patch = join(manager.paths.profile, 'cordis.patch.yml')
    writeFileSync(patch, ': broken')
    const uninitialized = new DesktopProjectManager(manager.paths, { ...manager.runtime, dsh: 'missing-runtime' })
    const backupPath = await uninitialized.disableAllPlugins()
    expect(existsSync(patch)).toBe(false)
    const backups = readdirSync(manager.paths.profile).filter(name => name.startsWith('cordis.patch.yml.bak-'))
    expect(backups).toHaveLength(1)
    expect(backupPath).toBe(join(manager.paths.profile, backups[0]!))
    expect(readFileSync(join(manager.paths.profile, backups[0]!), 'utf8')).toBe(': broken')
    expect(existsSync(join(manager.paths.profile, 'node_modules/plugin/package.json'))).toBe(true)
    const manifest = JSON.parse(readFileSync(join(manager.paths.profile, 'package.json'), 'utf8')) as {
      dependencies: Record<string, string>
      dsh: { profile: { bundles: string[] } }
    }
    expect(manifest.dependencies.plugin).toBe('1.0.0')
    expect(manifest.dsh.profile.bundles).not.toContain('plugin')
    expect(manifest.dsh.profile.bundles).toContain('@deepseek-ai/dsh-web-app')
    await manager.applyRelease()
    expect(readFileSync(patch, 'utf8')).toContain('[]')
  })

  it('needs no runtime or package manifest when no plugins have been installed', async () => {
    const { manager } = setup()
    await expect(manager.disableAllPlugins()).resolves.toBeUndefined()
    expect(existsSync(join(manager.paths.profile, 'package.json'))).toBe(false)
    expect(existsSync(manager.paths.lock)).toBe(false)
  })

  it('reports invalid profile JSON without replacing it', async () => {
    const { manager } = setup()
    await manager.applyRelease()
    const path = join(manager.paths.profile, 'package.json')
    writeFileSync(path, '{broken')
    await expect(manager.disableAllPlugins()).rejects.toThrow()
    expect(readFileSync(path, 'utf8')).toBe('{broken')
    expect(existsSync(manager.paths.lock)).toBe(false)
  })

  it('initializes the same pnpm settings as a Web profile without a Desktop build allowlist', async () => {
    const { manager } = setup()
    await manager.applyRelease()
    expect(readFileSync(join(manager.paths.profile, 'pnpm-workspace.yaml'), 'utf8'))
      .toBe('packages:\n  - .\n\nnodeLinker: hoisted\nautoInstallPeers: false\n')
  })

  it('opens a linked profile and migrates only the generated pnpm defaults', async () => {
    const { root, manager } = setup()
    const target = join(root, 'linked-profile')
    mkdirSync(target)
    mkdirSync(join(manager.paths.profile, '..'), { recursive: true })
    symlinkSync(target, manager.paths.profile, process.platform === 'win32' ? 'junction' : 'dir')
    await manager.applyRelease()
    const path = join(target, 'pnpm-workspace.yaml')
    const defaults = readFileSync(path, 'utf8')
    writeFileSync(path, `${defaults}strictDepBuilds: true\nallowBuilds:\n  node-pty: true\n  koffi: true\n  fs-ext: true\n  "@deepseek-ai/dsh-subprocess-local": true\n  '@google/genai': false\n  protobufjs: false\n  node-addon-require-builtin: false\n`)
    await manager.applyRelease()
    expect(readFileSync(path, 'utf8')).toBe(defaults)
    const custom = `${defaults}allowBuilds:\n  my-plugin: true\n`
    writeFileSync(path, custom)
    await manager.applyRelease()
    expect(readFileSync(path, 'utf8')).toBe(custom)
  })

  it('reports damaged application metadata as a reinstall failure', async () => {
    const { manager } = setup()
    writeFileSync(join(manager.runtime.dsh, 'desktop-runtime.json'), '{broken')
    await expect(manager.applyRelease()).rejects.toThrow()
  })

  it('preserves unknown files when initializing a profile', async () => {
    const { manager } = setup()
    mkdirSync(manager.paths.profile, { recursive: true })
    writeFileSync(join(manager.paths.profile, '.DS_Store'), 'metadata')
    writeFileSync(join(manager.paths.profile, 'user-file'), 'retain')
    await expect(manager.applyRelease()).resolves.toBeUndefined()
    expect(readFileSync(join(manager.paths.profile, '.DS_Store'), 'utf8')).toBe('metadata')
    expect(readFileSync(join(manager.paths.profile, 'user-file'), 'utf8')).toBe('retain')
    expect(readFileSync(join(manager.paths.profile, 'cordis.patch.yml'), 'utf8')).toContain('[]')
    expect(existsSync(join(manager.paths.profile, 'desktop-runtime-state.json'))).toBe(false)
  })

  it('initializes and restarts offline without executing pnpm', async () => {
    const { manager } = setup()
    await expect(manager.applyRelease()).resolves.toBeUndefined()
    await expect(manager.applyRelease()).resolves.toBeUndefined()
    expect(plugins(manager)).toEqual([])
    expect(JSON.parse(readFileSync(join(manager.paths.profile, 'package.json'), 'utf8'))).toMatchObject({ dependencies: {} })
  })

  it.skipIf(process.platform !== 'win32')('reuses the profile when the launch path changes only Windows letter casing', async () => {
    const { manager } = setup()
    await manager.applyRelease()
    const relaunched = new DesktopProjectManager(manager.paths, { ...manager.runtime, dsh: manager.runtime.dsh.toUpperCase() })
    await expect(relaunched.applyRelease()).resolves.toBeUndefined()
  })

  it.each(['changed', 'same-size', 'extra', 'missing'])('starts and reuses a profile without checking %s runtime bytes', async (operation) => {
    const { manager } = setup()
    if (operation === 'changed') writeFileSync(join(manager.runtime.dsh, 'package.json'), '{}')
    if (operation === 'same-size') writeFileSync(join(manager.runtime.dsh, 'package.json'), '{"type":"Module"}\n')
    if (operation === 'extra') writeFileSync(join(manager.runtime.dsh, 'extra'), '')
    if (operation === 'missing') unlinkSync(join(manager.runtime.dsh, 'package.json'))
    await expect(manager.applyRelease()).resolves.toBeUndefined()
    const relaunched = new DesktopProjectManager(manager.paths, manager.runtime)
    await expect(relaunched.applyRelease()).resolves.toBeUndefined()
    expect(existsSync(manager.paths.profile)).toBe(true)
  })

  it('keeps plugin files and patches through a compatible release and application relocation', async () => {
    const { root, manager } = setup()
    await manager.applyRelease()
    seedPlugin(manager)
    writeFileSync(join(manager.paths.profile, 'cordis.patch.yml'), '[]\n')
    const nextRoot = join(root, 'relocated', 'dsh')
    runtimeFixture(nextRoot, '1.1.0')
    const next = new DesktopProjectManager(manager.paths, { ...manager.runtime, dsh: nextRoot })
    await expect(next.applyRelease()).resolves.toBeUndefined()
    expect(plugins(next)).toEqual(plugins(manager))
    expect(readFileSync(join(manager.paths.profile, 'cordis.patch.yml'), 'utf8')).toBe('[]\n')
    expect(readFileSync(join(manager.paths.profile, 'node_modules/plugin/bundle.yml'), 'utf8')).toBe('[]\n')
  })

  it('preserves plugin files without running pnpm when bundled Node changes', async () => {
    const { root, manager } = setup()
    await manager.applyRelease()
    seedPlugin(manager)
    const dsh = join(root, 'new-node')
    runtimeFixture(dsh, '1.1.0', '24.18.0')
    const next = new DesktopProjectManager(manager.paths, { ...manager.runtime, dsh })
    await next.applyRelease()
    expect(plugins(next)).toEqual([{ name: 'plugin', version: '1.0.0', enabled: true }])
  })

  it('allows peer version mismatches to reach Host startup and remain available for recovery', async () => {
    const { root, manager } = setup()
    await manager.applyRelease()
    seedPlugin(manager)
    const dsh = join(root, 'next-major')
    runtimeFixture(dsh, '2.0.0')
    const next = new DesktopProjectManager(manager.paths, { ...manager.runtime, dsh })
    await expect(next.applyRelease()).resolves.toBeUndefined()
    await next.disableAllPlugins()
    expect(plugins(next)).toEqual([{ name: 'plugin', version: '1.0.0', enabled: false }])
  })
})

describe.each(['applyRelease', 'disableAllPlugins'] as const)('desktop profile lock during %s', (operation) => {
  it('preserves a live owner lock and leaves the profile untouched', async () => {
    const { manager } = setup()
    mkdirSync(manager.paths.profile, { recursive: true })
    const owner = `${String(process.pid)}\n`
    writeFileSync(manager.paths.lock, owner)
    await expect(manager[operation]()).rejects.toThrow('another profile operation is active')
    expect(readFileSync(manager.paths.lock, 'utf8')).toBe(owner)
    expect(readdirSync(manager.paths.profile)).toEqual(['lock'])
  })

  it('reclaims a stale owner lock and releases it after the operation', async () => {
    const { manager } = setup()
    mkdirSync(manager.paths.profile, { recursive: true })
    writeFileSync(manager.paths.lock, `${String(process.pid)}\n`)
    const probe = vi.spyOn(process, 'kill').mockImplementation(() => {
      throw Object.assign(new Error('process absent'), { code: 'ESRCH' })
    })
    try {
      await expect(manager[operation]()).resolves.toBeUndefined()
      expect(probe).toHaveBeenCalledExactlyOnceWith(process.pid, 0)
      expect(existsSync(manager.paths.lock)).toBe(false)
    } finally {
      probe.mockRestore()
    }
  })

  it.each(['invalid', '0', '-1', '9007199254740992'])('preserves a lock with invalid owner %s', async (owner) => {
    const { manager } = setup()
    mkdirSync(manager.paths.profile, { recursive: true })
    writeFileSync(manager.paths.lock, owner)
    await expect(manager[operation]()).rejects.toThrow('another profile operation is active')
    expect(readFileSync(manager.paths.lock, 'utf8')).toBe(owner)
  })

  it('rejects a directory at the lock path', async () => {
    const { manager } = setup()
    mkdirSync(manager.paths.lock, { recursive: true })
    await expect(manager[operation]()).rejects.toThrow('profile lock is not a regular file')
    expect(lstatSync(manager.paths.lock).isDirectory()).toBe(true)
  })

  it('rejects a linked lock without touching its target', async () => {
    const { root, manager } = setup()
    mkdirSync(manager.paths.profile, { recursive: true })
    const target = join(root, 'lock-target')
    mkdirSync(target)
    writeFileSync(join(target, 'sentinel'), 'retain')
    symlinkSync(target, manager.paths.lock, process.platform === 'win32' ? 'junction' : 'dir')
    try {
      await expect(manager[operation]()).rejects.toThrow('profile lock is not a regular file')
      expect(lstatSync(manager.paths.lock).isSymbolicLink()).toBe(true)
      expect(readFileSync(join(target, 'sentinel'), 'utf8')).toBe('retain')
    } finally {
      unlinkSync(manager.paths.lock)
    }
  })
})

describe('desktop link-backend projections', () => {
  it('removes .dsh-module-fallback projections when preparing a launch', async () => {
    const { manager } = setup()
    await manager.applyRelease()
    const profile = manager.paths.profile
    const target = join(profile, 'node_modules', 'my-bundle', 'node_modules', 'bridge')
    mkdirSync(target, { recursive: true })
    writeFileSync(join(target, 'package.json'), JSON.stringify({ name: 'bridge', version: '1.0.0' }))
    const owned = join(profile, '.dsh-module-fallback', 'node_modules', 'bridge')
    mkdirSync(dirname(owned), { recursive: true })
    symlinkSync(target, owned, process.platform === 'win32' ? 'junction' : 'dir')
    symlinkSync(owned, join(profile, 'node_modules', 'bridge'), process.platform === 'win32' ? 'junction' : 'dir')

    await manager.applyRelease()

    expect(existsSync(join(profile, '.dsh-module-fallback'))).toBe(false)
    expect(lstatSync(join(profile, 'node_modules', 'bridge'), { throwIfNoEntry: false })).toBeUndefined()
    expect(existsSync(join(target, 'package.json'))).toBe(true)
  })
})


it('adds the Desktop bundle to an existing profile before third-party overrides only once', () => {
  const root = temporaryRoot()
  createPluginProfile(root)
  const manifest = readProfileManifest('test', root)
  writeProfileManifest(root, { ...manifest, dsh: { profile: { bundles: ['@deepseek-ai/dsh-web-app', 'third-party'] } } })
  createPluginProfile(root)
  createPluginProfile(root)
  expect(readProfileManifest('test', root).dsh?.profile?.bundles).toEqual([
    '@deepseek-ai/dsh-web-app', '@deepseek-ai/dsh-desktop-host', 'third-party',
  ])
})

/**
 * The preinstalled packages at the exact versions the CLI manifest pins, read rather than restated so the seeding
 * fixture cannot drift from the installation it models.
 */
const PREINSTALLED_NAMES = ['dsh-pocket', 'dsh-mnemon', 'dsh-native-browser'] as const
const CLI_DEPENDENCIES: Readonly<Record<string, string>> = (JSON.parse(readFileSync(
  fileURLToPath(new URL('../../cli/package.json', import.meta.url)), 'utf8')) as { dependencies: Record<string, string> }).dependencies

/** The pinned version of one preinstalled package; a dropped pin fails the fixture instead of seeding a guess. */
function pinnedVersion(name: (typeof PREINSTALLED_NAMES)[number]): string {
  const version = CLI_DEPENDENCIES[name]
  if (version === undefined) throw new Error(`the CLI manifest no longer pins the preinstalled package ${name}`)
  return version
}
const PREINSTALLED: Readonly<Record<(typeof PREINSTALLED_NAMES)[number], string>> = {
  'dsh-pocket': pinnedVersion('dsh-pocket'),
  'dsh-mnemon': pinnedVersion('dsh-mnemon'),
  'dsh-native-browser': pinnedVersion('dsh-native-browser'),
}
function readDesktopManifest(manager: DesktopProjectManager): DesktopManifest {
  return JSON.parse(readFileSync(join(manager.paths.profile, 'package.json'), 'utf8')) as DesktopManifest
}
function writeDesktopManifest(manager: DesktopProjectManager, manifest: DesktopManifest): void {
  writeFileSync(join(manager.paths.profile, 'package.json'), JSON.stringify(manifest))
}
function installationAnchor(manager: DesktopProjectManager): string {
  return join(manager.runtime.dsh, 'node_modules', '@deepseek-ai', 'dsh', 'package.json')
}
/** Declare the preinstalled packages in the CLI manifest and install them into the runtime. */
function seedPreinstalledRuntime(dsh: string): void {
  const manifestPath = join(dsh, 'node_modules', '@deepseek-ai/dsh', 'package.json')
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as { dependencies: Record<string, string> }
  for (const [name, version] of Object.entries(PREINSTALLED)) {
    manifest.dependencies[name] = version
    const directory = writePackage(join(dsh, 'node_modules'), name, { version, dsh: { bundle: { patch: './bundle.yml' } } })
    writeFileSync(join(directory, 'bundle.yml'), '[]\n')
  }
  writeFileSync(manifestPath, JSON.stringify(manifest))
}
function hemiSetup(): { root: string; manager: DesktopProjectManager } {
  const { root, manager } = setup()
  seedPreinstalledRuntime(manager.runtime.dsh)
  return { root, manager }
}

describe('desktop preinstalled plugin seeding', () => {
  it('seeds the preinstalled bundles once, keeps them across restarts, and loads them as layers', async () => {
    const { manager } = hemiSetup()
    await manager.applyRelease()
    const manifest = readDesktopManifest(manager)
    expect(manifest.dsh.profile.bundles).toEqual(['@deepseek-ai/dsh-base', '@deepseek-ai/dsh-web-app', '@deepseek-ai/dsh-desktop-host', ...PREINSTALLED_NAMES])
    expect(manifest.hemiDesktop?.preinstalledBundles).toEqual([...PREINSTALLED_NAMES])
    expect(manifest.dependencies).toEqual({})
    const loaded = loadProfileDirectory('dsh', manager.paths.profile, installationAnchor(manager))
    expect(loaded.layers.map(layer => layer.packageName)).toEqual(expect.arrayContaining([...PREINSTALLED_NAMES]))
    // Hemi fork: the shared runtime fixture ships the Desktop package without its bundle declaration, so only the
    // preinstalled bundles are required to load.
    expect(loaded.skippedBundles.filter(skipped => Object.hasOwn(PREINSTALLED, skipped.packageName))).toEqual([])

    const before = readFileSync(join(manager.paths.profile, 'package.json'), 'utf8')
    await manager.applyRelease()
    expect(readFileSync(join(manager.paths.profile, 'package.json'), 'utf8')).toBe(before)
    expect(readDesktopManifest(manager).dsh.profile.bundles.filter(name => name === 'dsh-pocket')).toHaveLength(1)
  })

  it('adds the browser bundle to an upgraded profile without re-enabling Pocket', async () => {
    const { manager } = hemiSetup()
    await manager.applyRelease()
    const manifest = readDesktopManifest(manager)
    manifest.dsh.profile.bundles = ['@deepseek-ai/dsh-base', '@deepseek-ai/dsh-web-app', 'dsh-mnemon']
    manifest.hemiDesktop = { preinstalledBundles: ['dsh-pocket', 'dsh-mnemon'] }
    writeDesktopManifest(manager, manifest)

    await manager.applyRelease()

    const upgraded = readDesktopManifest(manager)
    expect(upgraded.dsh.profile.bundles).toEqual(['@deepseek-ai/dsh-base', '@deepseek-ai/dsh-web-app', '@deepseek-ai/dsh-desktop-host', 'dsh-mnemon', 'dsh-native-browser'])
    expect(upgraded.hemiDesktop?.preinstalledBundles).toEqual(PREINSTALLED_NAMES)
  })

  it.each([true, false])('preserves the profile dependency and selection of a user-installed browser bundle (enabled: %s)', async (enabled) => {
    const { manager } = setup()
    await manager.applyRelease()
    const manifest = readDesktopManifest(manager)
    manifest.dependencies['dsh-native-browser'] = '0.2.3'
    if (enabled) manifest.dsh.profile.bundles.push('dsh-native-browser')
    writeDesktopManifest(manager, manifest)
    const localPackage = writePackage(join(manager.paths.profile, 'node_modules'), 'dsh-native-browser', {
      version: '0.2.3', dsh: { bundle: { patch: './bundle.yml' } },
    })
    const localPatch = join(localPackage, 'bundle.yml')
    writeFileSync(localPatch, '[]\n')
    seedPreinstalledRuntime(manager.runtime.dsh)

    await manager.applyRelease()

    const seeded = readDesktopManifest(manager)
    expect(readFileSync(localPatch, 'utf8')).toBe('[]\n')
    expect(seeded.dsh.profile.bundles).toEqual([...manifest.dsh.profile.bundles, 'dsh-pocket', 'dsh-mnemon'])
    expect(seeded.dependencies).toEqual({ 'dsh-native-browser': '0.2.3' })
    expect(seeded.hemiDesktop?.preinstalledBundles).toEqual(PREINSTALLED_NAMES)
    const loaded = loadProfileDirectory('dsh', manager.paths.profile, installationAnchor(manager))
    expect(loaded.layers.find(layer => layer.packageName === 'dsh-native-browser')?.packageDir)
      .toBe(enabled ? join(manager.runtime.dsh, 'node_modules', 'dsh-native-browser') : undefined)
  })

  it('preserves user configuration, dependency versions, patches, and lockfiles while seeding', async () => {
    const { manager } = setup()
    await manager.applyRelease()
    const manifest = readDesktopManifest(manager)
    manifest.dependencies['my-plugin'] = '3.2.1'
    manifest.userTuning = { keep: true }
    writeDesktopManifest(manager, manifest)
    const profile = manager.paths.profile
    writeFileSync(join(profile, 'cordis.patch.yml'), '# my patch\n[]\n')
    writeFileSync(join(profile, 'pnpm-lock.yaml'), 'lockfileVersion: 9.0\n')
    seedPreinstalledRuntime(manager.runtime.dsh)

    await manager.applyRelease()

    const seeded = readDesktopManifest(manager)
    expect(seeded.dependencies).toEqual({ 'my-plugin': '3.2.1' })
    expect(seeded.userTuning).toEqual({ keep: true })
    expect(seeded.dsh.profile.bundles).toEqual(['@deepseek-ai/dsh-base', '@deepseek-ai/dsh-web-app', '@deepseek-ai/dsh-desktop-host', ...PREINSTALLED_NAMES])
    expect(readFileSync(join(profile, 'cordis.patch.yml'), 'utf8')).toBe('# my patch\n[]\n')
    expect(readFileSync(join(profile, 'pnpm-lock.yaml'), 'utf8')).toBe('lockfileVersion: 9.0\n')
  })

  it('keeps a recovery after seeding from re-enabling the preinstalled bundles', async () => {
    const { manager } = hemiSetup()
    await manager.applyRelease()
    await manager.disableAllPlugins()
    expect(readDesktopManifest(manager).dsh.profile.bundles).toEqual(['@deepseek-ai/dsh-base', '@deepseek-ai/dsh-web-app', '@deepseek-ai/dsh-desktop-host'])
    expect(readDesktopManifest(manager).hemiDesktop?.preinstalledBundles).toEqual([...PREINSTALLED_NAMES])

    await manager.applyRelease()

    expect(readDesktopManifest(manager).dsh.profile.bundles).toEqual(['@deepseek-ai/dsh-base', '@deepseek-ai/dsh-web-app', '@deepseek-ai/dsh-desktop-host'])
  })

  it('marks a legacy profile handled during recovery before the first preparation', async () => {
    const { manager } = setup()
    await manager.applyRelease()
    seedPreinstalledRuntime(manager.runtime.dsh)
    await manager.disableAllPlugins()
    expect(readDesktopManifest(manager).hemiDesktop?.preinstalledBundles).toEqual([...PREINSTALLED_NAMES])

    await manager.applyRelease()

    expect(readDesktopManifest(manager).dsh.profile.bundles).toEqual(['@deepseek-ai/dsh-base', '@deepseek-ai/dsh-web-app', '@deepseek-ai/dsh-desktop-host'])
  })

  it('records the disabled intent before the sanitize commit, so a crashed recovery cannot re-seed', async () => {
    const { manager } = setup()
    await manager.applyRelease()
    sanitizeCheckpoints.markedAtEntry.length = 0

    const backupPath = await manager.disableAllPlugins()

    expect(backupPath).toBeTruthy()
    expect(sanitizeCheckpoints.markedAtEntry).toEqual([true])
    expect(readDesktopManifest(manager).hemiDesktop?.preinstalledBundles).toEqual([...PREINSTALLED_NAMES])
    expect(readDesktopManifest(manager).dsh.profile.bundles).toEqual(['@deepseek-ai/dsh-base', '@deepseek-ai/dsh-web-app', '@deepseek-ai/dsh-desktop-host'])

    seedPreinstalledRuntime(manager.runtime.dsh)
    await manager.applyRelease()
    expect(readDesktopManifest(manager).dsh.profile.bundles).toEqual(['@deepseek-ai/dsh-base', '@deepseek-ai/dsh-web-app', '@deepseek-ai/dsh-desktop-host'])
  })

  it('needs no profile manifest for recovery even when the runtime preinstalls plugins', async () => {
    const { manager } = hemiSetup()
    await expect(manager.disableAllPlugins()).resolves.toBeUndefined()
    expect(existsSync(join(manager.paths.profile, 'package.json'))).toBe(false)
    expect(existsSync(manager.paths.lock)).toBe(false)
  })

  it('fails an installed preinstalled package that cannot serve as a bundle without changing the profile', async () => {
    const { manager } = hemiSetup()
    const directory = join(manager.runtime.dsh, 'node_modules', 'dsh-mnemon')
    rmSync(directory, { recursive: true, force: true })
    mkdirSync(directory, { recursive: true })
    writeFileSync(join(directory, 'package.json'), JSON.stringify({ name: 'dsh-mnemon', version: '0.5.45', dsh: { bundle: { patch: './bundle.yml' } } }))
    await expect(manager.applyRelease()).rejects.toThrow(/missing its declared patch file/)
    const manifest = readDesktopManifest(manager)
    expect(manifest.dsh.profile.bundles).toEqual(['@deepseek-ai/dsh-base', '@deepseek-ai/dsh-web-app', '@deepseek-ai/dsh-desktop-host'])
    expect(manifest.hemiDesktop).toBeUndefined()
  })

  it('reports a broken profile manifest during preparation without replacing it', async () => {
    const { manager } = hemiSetup()
    await manager.applyRelease()
    const path = join(manager.paths.profile, 'package.json')
    writeFileSync(path, '{broken')
    await expect(manager.applyRelease()).rejects.toThrow()
    expect(readFileSync(path, 'utf8')).toBe('{broken')
  })
})
