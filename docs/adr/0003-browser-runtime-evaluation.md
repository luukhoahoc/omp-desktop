# ADR 0003: Browser runtime evaluation gate

**Status:** Accepted; runtime selection deferred to measured spike
**Date:** 2026-11-30

## Context

The current implementation uses Rust-owned headless Chromium rendered into the app through screencast frames. It already has a private CDP pipe, a broker, an agent endpoint, and careful isolation from the Tauri webview. It lacks native browser chrome, full download/file-picker flows, audio forwarding, WebAuthn UI, and several profile features. The user accepts changing the runtime if it materially improves UX and performance.

A runtime change could affect all three platforms, package/update size, profile migration, imports, agent automation, site permissions, and the credential security boundary.

## Decision

Keep the existing Chromium implementation as the baseline. Do not select a replacement runtime until a measured cross-platform spike passes every critical requirement below and demonstrates a material improvement.

Critical requirements:

- Windows, macOS, and Linux delivery with a supportable update path.
- Persistent OMP profile and secure OS credential storage.
- Browser tabs, site permissions, user-driven upload, downloads, accessibility, IME, focus, clipboard, and required page interactions.
- Brokered agent browser access scoped to the owning OMP context.
- Credential values remain unreadable through agent CDP/eval after autofill.
- Remote pages do not execute in the Tauri app webview.
- No remote-debugging TCP port is opened or exposed.
- One OMP-wide profile can support concurrent OMP contexts without cross-context page access or last-close-wins corruption.

Score each candidate on the weighted measures in browser-chatgpt-parity.md: feature parity, interaction/latency, cross-platform delivery, agent security, profile/import/keychain support, and maintenance cost. Reject any candidate with a critical failure regardless of score.

Any alternative runtime requires an updated ADR with results, tested OS/browser versions, cold/warm performance, resource measurements, packaging implications, migration design, and security evidence.

## Consequences

- The current Chromium path may remain if alternatives do not meet the bar. Full feature scope is still required, so the incumbent also needs measured capability work.
- The spike must prove the shared profile/page ownership model before full UI implementation depends on it.
- The current Rust-owned process and broker boundaries remain required if the engine changes.
- Platform-specific features may be unavailable only with an explicit, accurate UI state and must be recorded in the feature matrix.
- No runtime change is justified by visual parity alone; responsiveness, reliability, security, and OS support are all release gates.

## Alternatives considered

1. Immediately replace the current renderer with an OS WebView. Rejected pending proof of CDP parity, profile and credential behavior, accessibility, and consistent behavior across all supported OSes.
2. Immediately bundle another Chromium distribution. Rejected pending package size, update/security servicing, profile import, and concurrency measurements.
3. Keep the current runtime without a spike or capability audit. Rejected because the user approved a runtime change if needed and current gaps are documented.
