---
description: "Records a persistence type transition and its compatibility acknowledgement."
kind: persistence-change
---

# 2026-11-09-session-execution-target

English | [中文](2026-11-09-session-execution-target.zh.md)

## Summary

Records an optional immutable execution target in Session metadata, independently of the cwd, the Agent preset, and the side-conversation origin.

## Table of Contents

- [Declaration](#declaration)
- [Compatibility](#compatibility)
- [Verification](#verification)
- [Dev Note](#dev-note)

<a id="declaration"></a>
## Declaration

```yaml persistence-change
schemaVersion: 1
id: 2026-11-09-session-execution-target
baseline: false
changes:
  - root: "JsonlHeaderLine"
    previous: "2026-11-20-side-session-origin"
    after: "498e633732a133ee968fb5ac412b23f2d0d1f89a0d4aa002c2605133352bb001"
    decision: same-version
  - root: "SessionHeader"
    previous: "2026-11-20-side-session-origin"
    after: "ca5f9b7716c50e832507c96f95eaad449bda87587fb788e830c1e0569adf6e6b"
    decision: same-version
```

<a id="compatibility"></a>
## Compatibility

Existing headers without executionTarget retain the deployment's default execution behavior. The transition applies to headers that may already carry origin "side" (2026-11-20-side-session-origin); the two optional fields are admitted independently and neither implies the other. Current readers preserve the provider and target id through JSONL encoding, header-only queries, cold reads and forks. Earlier V4 logical and physical header readers reject the additional field, so V4 remains safe without an additional event or a format bump. The runtime refuses unavailable explicit targets before fresh writer publication or semantic crash repair; it never drops the reference to run locally. Accepted historical schemas and format checkpoints are unchanged.

<a id="verification"></a>
## Verification

After the 2026-12-01 merge of dsh-v0.2.3-alpha.3: pnpm exec vitest run packages/session/session-format-v3-to-v4/tests/codec.spec.ts packages/session/session-persistence-jsonl/tests packages/core/session-store/tests/session.spec.ts packages/core/agent-loop/tests/resume.spec.ts packages/session/session-format-catalog: 32 files, 1005 tests passed, 1 skipped. The merged V4 codec splits the side origin and executionTarget from one validated header before the frozen V2 header codec, and restores both on its result. Reader direction: git show dsh-v0.2.3-alpha.3:packages/session/session-format-v3-to-v4/src/validation.ts admits only the required keys plus cwd, parentSession, origin and agentPreset, so that released reader rejects a header carrying executionTarget as malformed before any event is read. The original negative control remains recorded: a plain-Node process using the pre-change built JSONL reader rejected complete and header-only targeted artifacts without changing bytes while an untargeted local artifact opened and read. After the 2026-12-10 merge of dsh-v0.2.3-alpha.4, with the store tests moved to dsh-session-store: pnpm exec vitest run packages/session/session-format-v3-to-v4/tests/codec.spec.ts packages/session/session-persistence-jsonl/tests packages/core/session-store/tests packages/core/agent-loop/tests/resume.spec.ts packages/session/session-format-catalog: 51 files, 1556 tests passed, 1 skipped.

<a id="dev-note"></a>
## Dev Note

None.
