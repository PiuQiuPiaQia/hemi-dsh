---
description: "记录持久化类型更改及其兼容性确认。"
kind: persistence-change
---

# 2026-11-09-session-execution-target

[English](2026-11-09-session-execution-target.md) | 中文

## 概述

在 Session 元数据中记录可选且不可变的执行目标，独立于 cwd、Agent preset 和 side 会话来源。

## 目录

- [声明](#declaration)
- [兼容性](#compatibility)
- [验证](#verification)
- [开发备注](#dev-note)

<a id="declaration"></a>
## 声明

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
## 兼容性

不含 executionTarget 的已有 header 保留部署的默认执行行为。该变更作用于可能已带 origin "side" 的 header（2026-11-20-side-session-origin）；两个可选字段独立准入，互不蕴含。当前读取器在 JSONL 编码、header-only 查询、冷读取和 fork 中保留 provider 与目标 id。较早 V4 的逻辑及物理 header 读取器均拒绝新增字段，因此无需额外事件或格式升级即可保持 V4 的安全性。运行时在发布新 writer 或执行语义崩溃修复前拒绝不可用的显式目标，绝不丢弃引用转为本地运行。已接受的历史 schema 和格式 checkpoint 保持不变。

<a id="verification"></a>
## 验证

2026-12-01 合并 dsh-v0.2.3-alpha.3 之后：pnpm exec vitest run packages/session/session-format-v3-to-v4/tests/codec.spec.ts packages/session/session-persistence-jsonl/tests packages/core/session-store/tests/session.spec.ts packages/core/agent-loop/tests/resume.spec.ts packages/session/session-format-catalog：32 个文件、1005 项测试通过，1 项跳过。合并后的 V4 编解码在冻结的 V2 header 编解码之前，从一个已校验的 header 中同时拆出 side 来源与 executionTarget，并在其结果上恢复两者。读取方向：git show dsh-v0.2.3-alpha.3:packages/session/session-format-v3-to-v4/src/validation.ts 只准入必需键及 cwd、parentSession、origin、agentPreset，因此该已发布读取器会在读取任何事件前把带 executionTarget 的 header 判为格式错误。最初的负控记录仍然有效：使用改动前已构建 JSONL 读取器的 plain-Node 进程拒绝完整和仅 header 的带目标文件且不改字节，未指定目标的本地文件仍可打开及读取。2026-12-10 合并 dsh-v0.2.3-alpha.4 之后（存储层测试已迁至 dsh-session-store）：pnpm exec vitest run packages/session/session-format-v3-to-v4/tests/codec.spec.ts packages/session/session-persistence-jsonl/tests packages/core/session-store/tests packages/core/agent-loop/tests/resume.spec.ts packages/session/session-format-catalog：51 个文件、1556 项测试通过，1 项跳过。

<a id="dev-note"></a>
## 开发备注

无。
