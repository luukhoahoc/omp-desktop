# ADR 0001: Unified browser workbench and canonical tools

**Status:** Accepted for specification
**Date:** 2026-11-30

## Context

omp-desktop exposes Browser, Files, Terminal, and Changes through overlapping controls and surfaces. Browser Start tiles select dock tools; Terminal also has a separate drawer and a terminal-only desktop layout; Files has a standalone side surface and a docked version. These routes do not consistently initialize or select the same state. This matches the reported symptoms: a file opens in a different place and a browser-start terminal action may not produce a usable shell.

The app already has reusable tool implementations and a dock tab model. File Preview is a separate quick, read-only look. Git Browser is the existing Changes and history implementation.

## Decision

Create one Browser Workbench with a shared tab strip and canonical tool tabs for Browser pages, Files, Terminal, and Changes.

- Route every entry point to one canonical tool action and state per desktop context.
- Files becomes the only full Files workspace. File Preview remains a separate quick preview and routes to Files when the user asks to continue there.
- Terminal’s docked view is canonical. Existing drawer controls become focus shortcuts during migration. The terminal-only desktop tab remains a distinct layout backed by the same controller/lifecycle.
- Changes remains the existing Git Browser view, with all entry points focusing it.
- Opening an existing tool is idempotent and restores its relevant state.
- A tool selection is complete only when its data/runtime is initialized or a visible loading/error state is shown.

## Consequences

- Multiple existing UI entry points must be audited and changed together so none retains an independent state owner.
- Files loading/fetch conditions must use canonical workspace visibility, not the legacy side name.
- Terminal spawn/focus must be owned by the terminal controller and shared by docked and full-window layouts.
- Tool tabs are session/context scoped; profile data is OMP-wide. They must not be confused.
- Existing tab-close cleanup remains the single lifecycle boundary for per-tab browser and terminal resources.
- Workbench implementation must preserve File Preview and Git Browser contracts rather than duplicate those tools.
- This decision does not settle how the OMP-wide persistent browser profile shares data between concurrent browser contexts. That belongs to ADR 0003 runtime evaluation.

## Alternatives considered

1. Keep Files and Terminal as separate panes and add dock shortcuts. Rejected because this preserves duplicate state and does not fix the reported entry-point mismatch.
2. Make each tool a completely separate desktop tab. Rejected because it fragments related work and duplicates the current workspace problem.
3. Fold File Preview into the Files workspace. Rejected because the quick read-only preview is a distinct, useful interaction.
4. Create a second terminal process for the browser dock. Rejected because terminal entry points must reuse one controller and PTY per context.
