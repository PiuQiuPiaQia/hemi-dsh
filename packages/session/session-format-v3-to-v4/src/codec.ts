/** V4 framing with native tool-role admission and released physical rows. */

import { SessionFormatError, isSessionFormatJsonObject } from '@deepseek-ai/dsh-session-format'
import type { SessionFormatCodec, SessionFormatCurrentEncoder, SessionFormatHeader, SessionFormatEvent } from '@deepseek-ai/dsh-session-format'
import { releasedV2SessionFormatCodec } from '@deepseek-ai/dsh-session-format-v2-to-v3'
import { assertV4SourceRowAdmission } from './message-sources.ts'
import { assertV4RetiredSyntax } from './retired-syntax.ts'
import { assertV4SystemMessageFields } from './system-message.ts'
import { assertV4DeveloperData } from './developer.ts'
import { assertV4ForkResult } from './fork-result.ts'
import { assertV4ToolResultMessage } from './tool-role.ts'
import { assertReleasedV4Header } from './validation.ts'

/** V4-only header fields the frozen V2 header codec cannot represent, restored on the codec's result. */
type V4OnlyHeaderFields = {
  readonly origin?: 'side'
  readonly executionTarget?: NonNullable<SessionFormatHeader['executionTarget']>
}

/**
 * Split the V4-only `side` origin and `executionTarget` from a validated header, because the frozen
 * V2 header codec admits only `subagent` and no execution reference.
 * @param header - validated V4 header object.
 * @returns the header for the V2 codec and the V4-only fields to restore on its result.
 */
// Hemi fork: extend current V4 metadata without teaching historical V2 readers a new execution meaning.
function splitV4OnlyFields(header: SessionFormatHeader): readonly [SessionFormatHeader, V4OnlyHeaderFields] {
  const { origin, executionTarget, ...rest } = header
  return [
    { ...rest, ...(origin === 'side' || origin === undefined ? {} : { origin }) },
    {
      ...(origin === 'side' ? { origin } : {}),
      ...(executionTarget === undefined ? {} : { executionTarget }),
    },
  ]
}

function physicalV2(value: unknown): readonly [SessionFormatHeader, V4OnlyHeaderFields] {
  if (!isSessionFormatJsonObject(value) || value['version'] !== 4 || value['type'] !== 'session') {
    throw new SessionFormatError('expected format v4 physical header')
  }
  const { type: _type, ...header } = value
  assertReleasedV4Header(header)
  const [v2, v4Only] = splitV4OnlyFields(header)
  return [{ ...v2, type: 'session', version: 2 }, v4Only]
}

/**
 * V4 physical encoder and decoder retain the released row framing while
 * validating the native tool-role message directly.
 */
export const releasedV4SessionFormatCodec = Object.freeze({
  version: 4,
  decodeHeader(value: unknown) {
    const [header, v4Only] = physicalV2(value)
    return { ...releasedV2SessionFormatCodec.decodeHeader(header), ...v4Only, version: 4 }
  },
  createDecoder(value, recovery) {
    const [header, v4Only] = physicalV2(value)
    const decoder = releasedV2SessionFormatCodec.createDecoder(header, recovery)
    return {
      ...decoder,
      header: { ...decoder.header, ...v4Only, version: 4 },
      decodeRow(row, context) {
        assertV4RowAdmission(row)
        decoder.decodeRow(row, {
          emitRun: context.emitRun.bind(context),
          emitEvent: context.emitEvent.bind(context),
        })
      },
    }
  },
  encodeHeader(header, inheritedEventCount) {
    assertReleasedV4Header(header)
    const [v2, v4Only] = splitV4OnlyFields(header)
    const physical = releasedV2SessionFormatCodec.encodeHeader({ ...v2, version: 2 }, inheritedEventCount)
    return { ...physical, ...v4Only, version: 4 }
  },
  encodeEvent(event: SessionFormatEvent) {
    if (event.type === 'developer/message' && event['ignorable'] === true) {
      assertV4DeveloperData(event)
      assertV4RetiredSyntax(event)
    }
    assertV4RowAdmission(event)
    return releasedV2SessionFormatCodec.encodeEvent(event)
  },
} satisfies SessionFormatCodec & SessionFormatCurrentEncoder)

/**
 * Apply native V4 admission before a scanner discards a recoverable suffix.
 * Ignorable developer payloads require reader vocabulary; physical decoding defers them.
 * @param row - parsed physical row before framing and source-event range decoding.
 * @param knownEventTypes - installed event types, supplied by native readers before tail recovery.
 */
export function assertV4RowAdmission(row: unknown, knownEventTypes?: ReadonlySet<string>): void {
  if (isSessionFormatJsonObject(row)) {
    if (row['type'] === 'developer/message' && row['ignorable'] === true
      && knownEventTypes?.has('developer/message') !== true) return
    assertV4DeveloperData(row as unknown as SessionFormatEvent)
  }
  assertV4SourceRowAdmission(row)
  assertV4RetiredSyntax(row)
  assertV4SystemMessageFields(row)
  if (!isSessionFormatJsonObject(row) || row['type'] !== 'tool/result') return
  const event = row as unknown as SessionFormatEvent
  assertV4ToolResultMessage(event)
  assertV4ForkResult(event)
}
