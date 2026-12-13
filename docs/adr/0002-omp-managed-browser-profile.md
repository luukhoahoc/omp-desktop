# ADR 0002: OMP-managed browser profile and import

**Status:** Accepted for specification
**Date:** 2026-11-30

## Context

The current browser is launched with fresh per-tab Chromium profiles. The fork keeps a limited set of storage items in a shared store, and its close behavior is last-close-wins. It does not provide a durable, complete browser profile with history, bookmarks, password management, autofill, extension management, or user-directed import from another browser. It is isolated from the user’s regular browser, which is a security property to retain.

Users approved a persistent OMP-owned profile shared across OMP desktop contexts and explicit imports from Chrome, Edge, Firefox, Brave, and Safari where available.

## Decision

Provide one OMP-owned persistent Browser profile, isolated from every source browser profile. Share the profile’s user data across OMP contexts while retaining page ownership and agent isolation.

Support selective one-time import of bookmarks, history, cookies/sessions, passwords, autofill, compatible extensions, and open tabs. Offer source detection, category availability, preview counts, merge/dedupe, repeat import, progress, cancellation, and result reporting. HTML bookmarks are the fallback where direct profile reading is unavailable.

Store credentials in the platform’s secure credential service. Imported extensions are disabled until individually reviewed and approved. Agent history access requires a distinct user permission. Credentials never enter agent prompts, transcripts, logs, or browser-context payloads.

A source browser remains unchanged. Import is copy-only and never continuous synchronization. Clearing or resetting OMP Browser data affects only the OMP profile.

## Consequences

- A runtime/architecture spike must prove that the persistent shared data profile can serve isolated, concurrent OMP contexts without page takeover, cross-context agent access, or profile corruption.
- Source detection and import categories are platform dependent. The UI must show what is actually available and explain unavailable categories accurately.
- Password import/fill is blocked on a platform without secure credential storage; plaintext fallback is prohibited.
- Browser profile migration from the existing limited store must be atomic, recoverable, verified, and preserve supported cookies/local storage.
- Credential autofill must remain unreadable to agent CDP/eval. If the runtime cannot enforce this, password features are not eligible for release.
- Data reset must coordinate profile shutdown and must not delete downloads unless the user explicitly selects them and confirms.
- The exact storage layout and runtime are implementation details to be settled by measured evidence in ADR 0003.

## Alternatives considered

1. Reuse a personal Chrome/Edge profile directly. Rejected because it crosses profile ownership boundaries, risks changing source data, and conflicts with the existing isolation model.
2. Keep temporary browser profiles and copy selected storage files on close. Rejected because it cannot provide coherent cross-tab state and retains last-close-wins behavior.
3. Import only bookmarks. Rejected because the user explicitly approved the full set of available data categories.
4. Store passwords in an app JSON settings file. Rejected because it cannot meet the approved secure-storage requirement.
5. Sync changes back to source browsers. Rejected because the approved workflow is an explicit one-time copy and should not mutate another browser.
