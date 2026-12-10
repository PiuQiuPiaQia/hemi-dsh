---
description: "记录持久化类型更改及其兼容性确认。"
kind: persistence-change
---

# 2026-12-10-hemi-summary-request-alpha4-sources

[English](2026-12-10-hemi-summary-request-alpha4-sources.md) | 中文

## 概述

只读的遗留记忆事件声明跟随合并上游 DSH 0.2.3-alpha.4 带来的 Message 来源变更。

## 目录

- [声明](#declaration)
- [兼容性](#compatibility)
- [验证](#verification)
- [开发备注](#dev-note)

<a id="declaration"></a>
## 声明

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
## 兼容性

自研记忆工具移除后没有任何写入方产生 hemi-memory/summary-request；该声明只为旧会话可读而保留。该变更仅通过 data.messages 共享的 Message 类型波及此事件：上游新增了 developer 角色消息的 session-auto-resume 来源，并替换了一个 user 角色消息变体。已存储的记录保留录制时的变体。会话恢复检查 header 字段、事件信封、序列与继承截点，事件数据只在 surface 事件回放时校验。用量投影通过非严格的 memoryRequestSchema 读取此类型的事件，只保留 config.provider 与 config.model，因此新旧记录都不会经 data.messages 解释。该事件中不会出现新变体，Session 格式版本保持不变。

<a id="verification"></a>
## 验证

pnpm exec vitest run packages/hemi/routing/tests/usage.spec.ts：11 个测试通过。以合并前清单运行 persistence-review，event:hemi-memory/summary-request.data.messages[] 下仅列出新增的 developer 角色 session-auto-resume 来源 form 和 user 角色变体替换。

<a id="dev-note"></a>
## 开发备注

无。
