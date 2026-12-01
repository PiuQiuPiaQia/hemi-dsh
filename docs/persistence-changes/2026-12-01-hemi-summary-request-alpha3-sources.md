---
description: "Records a persistence type transition and its compatibility acknowledgement."
kind: persistence-change
---

# 2026-12-01-hemi-summary-request-alpha3-sources

English | [中文](2026-12-01-hemi-summary-request-alpha3-sources.zh.md)

## Summary

The read-only legacy memory event declaration follows the upstream Message source changes merged with DSH 0.2.3-alpha.3.

## Table of Contents

- [Declaration](#declaration)
- [Compatibility](#compatibility)
- [Verification](#verification)
- [Dev Note](#dev-note)

<a id="declaration"></a>
## Declaration

```yaml persistence-change
schemaVersion: 1
id: 2026-12-01-hemi-summary-request-alpha3-sources
baseline: false
changes:
  - root: "event:hemi-memory/summary-request"
    previous: "2026-11-26-hemi-summary-request-cua-sources"
    after: "60e8bc7d83426a51e0ece1f7d7f70ed20b8f42d4f4ee1bb17d96bc9a40e9aee3"
    decision: same-version
```

<a id="compatibility"></a>
## Compatibility

No writer produces hemi-memory/summary-request since the self-built memory tools were removed; the declaration exists so old sessions stay readable. The change reaches this event only through the Message type shared by data.messages: upstream added the im source with its catalog, relay, notice, snapshot, instructions and recall forms, the todo-reminder source with its notice, instructions, catalog, recall, snapshot and relay forms, and the recall form of the plugin-reference source, and replaced one user-role message variant. Stored records keep the variants they were recorded with. Session restore validates event data only for surface events, and the usage projection reads only config.provider and config.model through a non-strict schema, so neither older nor newer records are interpreted through data.messages. No reader can meet the new variants in this event, so the Session format version remains unchanged.

<a id="verification"></a>
## Verification

pnpm exec vitest run packages/hemi/routing/tests/usage.spec.ts: 11 tests passed. persistence-review against the pre-merge inventory lists, under event:hemi-memory/summary-request.data.messages[], only the added im, todo-reminder and plugin-reference source forms and the user-role variant replacement.

<a id="dev-note"></a>
## Dev Note

None.
