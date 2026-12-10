/**
 * File-reference discovery seam shared by host-backed user interfaces.
 *
 * @module @deepseek-ai/dsh-file-reference
 */

import { type Context } from '@deepseek-ai/cordis'
import type { Agent } from '@deepseek-ai/dsh-agent'
import { Remote, RemoteError, TypertRemoteService } from '@deepseek-ai/dsh-typert-protocol'

import type { FileReferenceCandidate } from './types.ts'

export { activeAtToken, formatFileMention } from './grammar.ts'
export type { ActiveAtToken, FileReferenceCandidate } from './types.ts'

/** Model guidance for path-only references selected by a user interface. */
export const FILE_REFERENCE_PROMPT = 'Tokens prefixed with @ are paths the user explicitly referenced. Relative paths resolve from the workspace root; absolute paths identify files or directories on the host. A trailing slash marks a directory: list it when its contents matter. Anything else is a file: use the read tool when its contents are needed, and do not claim to have inspected it before reading. @"..." quotes a path containing spaces.'

declare module '@deepseek-ai/cordis' {
  interface Context {
    fileReferences: FileReferenceService
  }
}

// Hemi fork: the seam owns its Remote namespace, so its refusal code is declared here.
declare module '@deepseek-ai/dsh-typert-protocol' {
  interface RemoteErrorDetailsMap {
    /** The composed file-reference provider cannot search this execution environment. */
    'file-reference/unsupported-environment': Record<string, never>
  }
}

// Hemi fork: local-only discovery must refuse an explicit execution environment before Host I/O.
/** The selected provider cannot enumerate files in this execution environment. */
export class FileReferenceEnvironmentUnsupportedError extends Error {
  /** Stable failure identity for a provider that cannot enumerate this environment. */
  readonly code = 'FILE_REFERENCE_ENVIRONMENT_UNSUPPORTED'

  constructor() {
    super('File suggestions are unavailable in this execution environment; enter the path directly.')
    this.name = 'FileReferenceEnvironmentUnsupportedError'
  }
}

/**
 * Host capability for cancellable file-reference discovery. The seam owns the
 * `fileReferences` Remote namespace, so every provider exports it.
 */
export abstract class FileReferenceService extends TypertRemoteService {
  constructor(ctx: Context) {
    super(ctx, 'fileReferences')
  }

  /**
   * List file and directory candidates for one agent's working directory.
   * @param agent - target agent whose session cwd bounds discovery.
   * @param query - path text following `@` or `@"`.
   * @param signal - caller cancellation.
   * @returns deterministic path-only candidates.
   */
  abstract list(
    agent: Agent,
    query: string,
    signal: AbortSignal,
  ): Promise<FileReferenceCandidate[]>

  /**
   * Remote face of {@link FileReferenceService.list}, exported as `fileReferences/list`.
   * @param agent - target agent resolved from the Session identity on the wire.
   * @param query - path text following `@` or `@"`.
   * @param signal - caller cancellation.
   * @returns deterministic path-only candidates from the active provider.
   */
  @Remote('list')
  async remoteList(
    agent: Agent,
    query: string,
    signal: AbortSignal,
  ): Promise<FileReferenceCandidate[]> {
    // Hemi fork: local-only discovery refuses an explicit execution environment before Host I/O.
    try { return await this.list(agent, query, signal) }
    catch (cause: unknown) {
      if (cause instanceof FileReferenceEnvironmentUnsupportedError) {
        throw new RemoteError('file-reference/unsupported-environment',
          'File suggestions are unavailable in this execution environment; enter the remote file path directly', {}, { cause })
      }
      throw cause
    }
  }
}

export default FileReferenceService
