---
description: "Records a persistence type transition and its compatibility acknowledgement."
kind: persistence-change
---

# 2026-12-10-hemi-summary-request-alpha4-sources

English | [中文](2026-12-10-hemi-summary-request-alpha4-sources.zh.md)

## Summary

The read-only legacy memory event declaration follows the upstream Message source changes merged with DSH 0.2.3-alpha.4.

## Table of Contents

- [Declaration](#declaration)
- [Compatibility](#compatibility)
- [Verification](#verification)
- [Dev Note](#dev-note)

<a id="declaration"></a>
## Declaration

```yaml persistence-change
schemaVersion: 1
id: 2026-12-10-hemi-summary-request-alpha4-sources
baseline: false
changes:
  - root: "event:hemi-memory/summary-request"
    previous: "2026-12-01-hemi-summary-request-alpha3-sources"
    after: "8fecd10368d0bb364d9f6e9712423b1ba08708a8f10c7f5902a3468339db0ec2"
    decision: same-version
```

<a id="compatibility"></a>
## Compatibility

No writer produces hemi-memory/summary-request since the self-built memory tools were removed; the declaration exists so old sessions stay readable. The change reaches this event only through the Message type shared by data.messages: upstream added the session-auto-resume source for developer-role messages and replaced one user-role message variant. Stored records keep the variants they were recorded with. Session restore checks header fields, event envelopes, sequences, and the inherited cut, and replays event data only for surface events. The usage projection reads an event of this type through the non-strict memoryRequestSchema and keeps only config.provider and config.model, so neither older nor newer records are interpreted through data.messages. No reader can meet the new variants in this event, so the Session format version remains unchanged.

<a id="verification"></a>
## Verification

pnpm exec vitest run packages/hemi/routing/tests/usage.spec.ts: 11 tests passed. persistence-review against the pre-merge inventory lists, under event:hemi-memory/summary-request.data.messages[], only the added session-auto-resume developer-role source form and the user-role variant replacement.

<a id="dev-note"></a>
## Dev Note

None.
