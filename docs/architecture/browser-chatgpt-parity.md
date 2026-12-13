# Browser parity and unified workbench specification

**Status:** Approved. Unified Workbench integration is implemented and the frontend build passes on Linux. Browser profile/runtime and import remain gated on the architecture spike.

**Reference snapshot:** 2026-11-30
**Platforms:** Windows, macOS, Linux

## 1. Purpose

Make omp-desktop’s built-in browser a coherent, full-featured work surface with the user-facing browser capabilities documented for ChatGPT Desktop Work/Codex, while keeping omp-desktop’s identity, app shell, and Rust-owned security boundaries.

The related workspace problem is part of the same change: Browser, Files, Terminal, and Changes currently have overlapping entry points and separate state. They must behave as one workspace with one canonical surface for each tool. A user may open a tool from the browser start page, toolbar, command/keybinding, rail, menu, file link, or terminal-only desktop tab; each route must focus the same tool instance and state for its context.

This specification records the approved product scope and implementation constraints. The owner approved implementation on November 30, 2026; delivery status is tracked below.

## 2. User problem and baseline evidence

Users report that opening files uses a separate surface, opening a terminal from the built-in browser does not reliably start a shell, and the same tools appear in multiple places.

At specification time, source inspection showed a routing/state mismatch:

- The browser start page lists Terminal, Changes, and Files. Its tool handler calls the dock opener. The dock opener changes the selected tool and opens the Browser side; it does not itself call the terminal controller’s open/toggle action.
- Terminal state still has a separate drawer open flag. The shell spawn effect runs when that flag is open. The default terminal auto-open setting is false. There is also a terminal-only desktop layout.
- Files can be shown as the standalone Files side or as a dock tool. File data loading is keyed to the standalone Files side, so selecting the Files dock tool does not necessarily satisfy the same loading condition.
- Current browser documentation has a contradiction: its general limits say there is no browser-state persistence, while its Kept storage section describes copying Local State, cookies, and local storage between per-tab profiles. The Rust implementation and test confirm only that limited set is kept; History is not copied, and the last tab closed replaces the shared store.
- Browser, Files, Terminal, and Changes can therefore be reached through multiple controls without all controls resolving to one canonical state.
- File Preview is a separate, intentionally quick, read-only surface. The Git Browser is the Changes and history surface.

These are code-path findings, not a runtime reproduction. No runtime test was run while producing this specification.

Relevant source: [browser.md](browser.md), [file-comments.md](file-comments.md), [file-preview.md](file-preview.md), [terminal.md](terminal.md), and the Browser Start, dock, terminal, and Files modules referenced in the repository map in AGENTS.md.

## 3. Approved scope and decisions

The user accepted the proposed scope across the clarification rounds:

1. Use the current ChatGPT Desktop built-in browser in Work/Codex as the reference, based on public, documented browser capabilities. Do not use the retired Atlas product as the reference.
2. Cover Windows, macOS, and Linux. A capability unavailable on a particular platform or source browser must be shown as unavailable with a reason; do not imply it worked.
3. Keep omp-desktop’s app shell and identity, while matching the reference browser’s interaction quality and documented feature set.
4. Unify Browser, Files, Terminal, and Changes in one docked workbench. Remove duplicate tool surfaces and make all entry points focus the same canonical state.
5. The docked Terminal is the canonical terminal workbench. The old drawer becomes an entry point/focus shortcut. A terminal-only desktop tab remains a distinct full-window layout, using the same terminal controller and lifecycle.
6. Files has one canonical workspace. File Preview remains a separate quick preview; Git Browser remains the Changes/history tool.
7. Use one OMP-owned persistent browser profile, isolated from Chrome, Edge, Firefox, Brave, and Safari profiles. Keep credentials in the operating system credential store.
8. Support importing from Chrome, Edge, Firefox, Brave, and Safari when a source is present and the platform permits access. Include bookmarks, history, cookies/sessions, passwords, autofill, compatible extensions, and open tabs. Let users choose categories, preview import counts, merge/dedupe, repeat an import from Settings, and use HTML bookmarks as a fallback. Imported extensions require explicit approval.
9. Never add stored credentials to agent prompts, transcripts, logs, or browser-context payloads. Agent access to browser history requires explicit user permission.
10. The user accepts changing the current browser runtime if measurements show a material UX or performance improvement and the security, platform, and agent-browser requirements still hold.
11. Preserve the existing Rust-owned process, filesystem, CDP broker, and approval boundaries. The webview must not gain authority to choose a filesystem path, shell, executable, CDP endpoint, or browser policy.

## 4. Goals

- Deliver the documented Work/Codex browser user flows in a desktop-integrated surface.
- Route every Browser, Files, Terminal, and Changes entry point to one canonical workbench and one state owner per tool/context.
- Make a browser profile persist across app restarts and omp desktop tabs without sharing or modifying another browser’s profile.
- Make browser import, password handling, site permissions, history access, and reset understandable and permission-aware.
- Keep user actions responsive during browser load, large project/file views, imports, terminal startup, and browser tab switching.
- Make keyboard, focus, screen-reader, contrast, and translation behavior consistent with omp-desktop.

## 5. Non-goals

- Reproducing the entire ChatGPT desktop product: voice, chat history, model selection, plans, projects, or unrelated agent features are outside this specification.
- Pixel-copying ChatGPT branding. Use omp-desktop’s visual system and native title bar while matching the browser’s navigation and interaction patterns.
- Replacing omp’s approval modes or treating direct terminal commands as agent-approved actions.
- Live synchronization with a source browser. Import is an explicit copy, never a two-way sync.
- Reading or changing the source browser’s profile.
- Implementing arbitrary browser extensions. Only extensions compatible with the chosen runtime and security model may be imported.
- Making a claim of complete parity for an OS/source browser when an explicitly listed capability is unavailable there.

## 6. Product information architecture

### 6.1 Unified Workbench

The Browser side becomes the **Workbench**. It owns one top-level tab strip containing browser page tabs and the canonical tool tabs:

- Browser pages
- Files
- Terminal
- Changes

The selected tab determines the body shown beneath the shared workbench chrome. Browser pages retain browser navigation controls. Tool tabs show the tool’s own controls in the same workbench frame. Selecting a tool must not leave an unrelated browser surface visually active behind it.

The strip supports clear active/loading/error states and preserves selection when the user moves between desktop conversations. It must not create duplicate tool instances when reached from different entry points.

The app’s existing sidebar, conversation tabs, status bar, and Settings remain app-level navigation. They are not copied into the browser workbench.

### 6.2 Canonical tool surfaces

**Browser:** one page-tab set for the active OMP browser context and persistent OMP Browser profile.

**Files:** one project-scoped file tree and file workspace. All Files entry points focus it and select the requested path or location. Browser downloads may be revealed from this workspace when they are inside the project. File Preview remains a fast, read-only preview. File comments/marks and current save behavior remain available from the canonical Files workspace.

**Terminal:** one terminal controller and PTY state for a given desktop tab/context. Every terminal entry point focuses that controller; a repeated open focuses the existing terminal rather than spawning a second shell. The terminal-only desktop tab remains a full-window layout connected to the same controller model and cleanup rules. Do not keep a second drawer-only terminal state.

**Changes:** one Git Browser surface for working-tree changes, file diffs, history, and existing stage/discard/ship capabilities. All entry points route to the same view state. Git reads continue through gix under the existing contract.

### 6.3 Tool routing

Every route must call the same canonical action:

| Entry point | Required result |
|---|---|
| Browser start-page tool tile | Select the matching workbench tab and initialize its data/runtime |
| Browser start-page file suggestion | Open Files, select the file, and show its preview/editor state; never navigate the browser to a filesystem path |
| Browser toolbar/command/keybinding | Focus or toggle the canonical workbench/tool according to the control’s label |
| Files rail or existing Files action | Focus the canonical Files workbench tab |
| Terminal rail, command, keybinding, or drawer shortcut | Focus the canonical Terminal workbench tab and start/focus its existing PTY |
| Terminal-only desktop tab | Show the same PTY/controller in the full-window terminal layout |
| Changes rail, file-diff action, or browser tile | Focus the canonical Changes tab and select the relevant file/commit when provided |
| File Preview | Remain a quick preview; “Open in Files” focuses Files on that path |
| Browser download reveal | Focus Files if the download is in the project, otherwise reveal/open the containing OS folder through a Rust-owned command |

The tool opener is idempotent. Opening an already-open tool restores its last selected file, terminal scroll/focus, or Changes selection. Initialization must be awaited or reported as a visible loading/error state; changing a selected tab alone is not success.

### 6.4 Workbench state ownership

- Workbench tool selection and Browser page tabs are scoped to the relevant OMP desktop context. One desktop conversation must not silently take over another conversation’s active page.
- The persistent profile is OMP-wide. Its bookmarks, history, cookies, password store, autofill, and approved extensions are shared profile data.
- Browser pages remain attributable to their owning context. Agent operations must not gain access to pages owned by another context unless the user explicitly selects/shares one.
- Terminal controller/PTY and Files/Changes view state are scoped to the desktop tab/project context and survive switching away and back while the tab remains open.
- Closing a desktop tab performs the existing complete tab cleanup. Closing/hiding the Workbench does not itself close the browser profile, terminal, or browser page state.
- App restart restores safe UI selection and browser profile state. Do not restore an agent action in progress, silently restart a shell command, or replay a download/import.

The runtime spike must resolve how one persistent profile can support isolated per-context page ownership and concurrent omp sessions without last-close-wins storage or cross-context agent access. This is a design gate, not a reason to weaken the above requirements.

## 7. Browser feature requirements

### 7.1 Browser navigation and page tabs

Required browser chrome:

- Address/search field that distinguishes a URL, search query, and project-file suggestion.
- Back, forward, reload/stop, home/start page, and external-open action.
- New tab, close tab, close others, duplicate, reorder, and restore the most recently closed page tab.
- Page title, favicon, loading progress/state, active tab, and clear browser error/retry state.
- Context menu for link/image/page actions that are supported by the runtime.
- Browser zoom controls and a find-in-page panel with next/previous match and match count.
- Keyboard navigation and shortcuts for address focus, new/close tab, back/forward, reload, find, and tab movement. Shortcuts must not steal keystrokes from xterm or the composer.
- Safe URL parsing, certificate/network errors, popup behavior, and redirect feedback. Do not silently route a failed page to a different engine or browser.

### 7.2 Page interaction

- Render normal interactive websites in a browser surface that supports pointer, wheel, keyboard, text selection, copy/paste, IME/dead keys, and accessible focus.
- Support native file chooser workflows for user-initiated uploads. The agent may not automate selection of a local file through a hidden picker.
- Support browser downloads with progress, cancel, destination choice, open/reveal, error state, and a history of downloads. The default destination is the system Downloads folder, with a Settings option to choose the destination or ask each time. Downloaded files are never deleted by clearing browser history.
- Preserve clear, bounded loading and error states. A hung or crashed browser must be recoverable without making unrelated workbench tools unavailable.
- Support the normal browser clipboard and page context-menu operations without allowing remote page content to execute in the app webview.

### 7.3 Profile browser data

Provide Settings → Browser controls for:

- OMP Browser profile status and storage location summary, without exposing an unsafe arbitrary profile path.
- Clear browsing history, cookies/site data, cache, saved passwords, autofill data, and downloaded-file list individually, plus a clearly labeled full profile reset.
- Site permission list with per-site review, revoke, and reset.
- Password manager, autofill, bookmarks/favorites, history search, downloads, and imported/installed extension management.
- Import browser data, repeat a prior import, and inspect import results.
- Explain when a feature is unavailable on the current OS, a source browser, or the configured runtime.

History supports search, time/date context, deletion of one entry, selected entries, or all entries. Clearing history does not delete downloads or passwords.

Bookmarks support add, edit, delete, search, and open in a new page tab. Autofill and password saving/filling are user initiated, visibly tied to the current site, and allow the user to review or remove stored items.

Extensions can be viewed, disabled, enabled, or removed. Any imported extension is initially disabled until the user reviews its requested permissions and explicitly enables it. Unsupported extensions are reported as skipped, not silently imported.

### 7.4 Site permissions and agent access

- Default website permission behavior is **Ask** for capabilities requiring user trust.
- A permission request shows the requesting origin, the requested capability, and the available choices: allow once, always allow for this origin, or block. Persistent grants are visible and revocable in Settings.
- The policy covers site capabilities such as notifications, location, camera, microphone, clipboard, pop-ups, and downloads/uploads when the runtime supports them. The UI lists only actual runtime capabilities.
- Browser history is private profile data. If an agent requests history access, show a distinct, scoped approval with the requested time range/query and the purpose. Denial returns no history. Approval does not expose passwords, autofill secrets, or unrelated profile data.
- Existing omp tool approvals remain in force for agent browser actions. Browser site access and omp tool approval are separate decisions.
- Ask ChatGPT on selected page text or a selected page region sends only the user-selected content with a clear preview of what will be shared.
- Ask for Changes on a localhost page opens a composer request with the page URL and the user-selected text/region. It targets the active project only when that project is unambiguous. File changes remain subject to omp’s normal tool approval flow.
- Browser content, including links, page text, screenshots, HTML, extension output, and download names, is untrusted input. It must not change app commands, policy, file paths, or approvals.

### 7.5 Credential protection

Credential handling is a release blocker, not an optional polish item.

- Store imported and saved credentials through the platform’s secure credential service: Windows Credential Manager/DPAPI-backed storage, macOS Keychain, or an available Linux Secret Service/keyring.
- Do not store plaintext passwords in browser.json, a normal JSON settings file, logs, prompt text, transcript frames, extension diagnostics, or import summaries.
- Never send a stored credential to omp, an agent prompt, browser history, or a page-context payload.
- Autofill requires an explicit user action and is visibly limited to the current site/form.
- The runtime/broker must prevent the agent-facing CDP/eval route from reading saved or autofilled credential values. If the chosen runtime cannot enforce that separation, password import and autofill cannot ship as enabled features.
- If a platform keyring is unavailable or locked, password import/save/fill is disabled with a clear recovery message. Never silently fall back to plaintext storage.
- Password import reports counts and errors only. It does not render secret values in the preview.
- The browser security review must test credential exfiltration through CDP, screenshots, page selection, logs, and extensions.

## 8. Browser data import

### 8.1 Sources and availability

Offer Chrome, Edge, Firefox, Brave, and Safari when installed and readable on the current OS. Detect actual profiles and show only available sources. Safari is a macOS source and requires the user’s system permission when the OS protects its data. A locked profile, unsupported encryption, missing keyring, or unavailable OS permission produces a specific explanation and a usable fallback where possible.

HTML bookmarks import is the fallback for any source where bookmark import is possible but direct profile reading is not. Do not claim a source’s passwords, sessions, or extensions were imported when the source could not provide them.

### 8.2 Categories

The import UI offers independent selection for:

- Bookmarks
- Browsing history
- Cookies and active site sessions
- Passwords
- Autofill data
- Compatible extensions
- Open tabs

A category can be disabled when unavailable, with a reason. Default selections and sensitivity labels must be reviewed before implementation; credentials and cookies require a distinct confirmation.

### 8.3 Flow and data rules

1. Settings → Browser → Import opens a native, platform-appropriate source picker/list.
2. The user selects a source/profile, then categories.
3. The app inspects a read-only snapshot and displays counts, source profile, skipped categories, and any credential/keyring requirement. It never displays secret values.
4. The user confirms one-time copy. Source browser data remains unchanged.
5. The import runs with progress, cancellation, per-category result, and an error summary. A failed category does not report success for the whole import.
6. Repeating an import is explicit. Merge/dedupe by stable category-specific keys, preserve existing OMP data, and do not duplicate identical records. Show added/updated/skipped counts.
7. Open tabs become page tabs in the selected OMP context; importing them does not navigate automatically.
8. Imported extensions remain disabled until reviewed and approved individually.
9. The import result is retained as non-secret metadata so the user can inspect what was copied.

Import must use a stable snapshot if the source browser is running or its data files are locked. It must not terminate another browser without the user’s choice. Sensitive data handling and source-specific decryption stay in Rust or an audited native boundary, not in webview JavaScript.

## 9. Files, Terminal, and Changes requirements

### 9.1 Files

- Replace overlapping Files entry points with one canonical Files workbench tab.
- Preserve current project-root rules and Rust validation. The webview never chooses an arbitrary host path.
- Support project tree navigation, changed/commented filters, file search, text/image/binary/too-large/missing/outside states, file preview, existing file comments/marks, and supported save behavior.
- A file suggestion from the browser start page and “Open in Files” from File Preview must select the same file in the same workspace.
- When a project has no Git repository, preserve the existing project file-search fallback.
- Keep File Preview available as a read-only quick surface. It is not a second file manager.
- Show loading/error state when file tree or content has not loaded. A selected tab without initialized data is not considered a successful open.

### 9.2 Terminal

- Remove the independent drawer state as a second terminal UI. Existing terminal buttons and shortcuts focus the docked Terminal tab; the drawer entry becomes a compatibility shortcut during migration.
- Keep one PTY/controller per terminal context. All open routes focus the existing PTY and preserve input, scrollback, selection, and resize behavior.
- Starting Terminal from the browser start page creates or focuses the shell and shows a visible startup/failure state.
- A terminal-only desktop tab uses the same PTY controller, Rust ownership, shell configuration, process-tree cleanup, and lifecycle as the docked terminal.
- A visible notice must make clear that a shell runs with the user’s full OS rights and does not inherit omp agent approvals. Terminal input/output never enters the agent prompt automatically.
- Browser navigation, file tree loading, and terminal resize must not freeze each other.

### 9.3 Changes

- Keep one Changes view backed by the existing Git Browser/gix implementation.
- All routes focus the canonical Changes tab; links from file edits select the corresponding file.
- Preserve stage/discard confirmation, commit/history reading, branch behavior, caps, truncation warnings, and current ship flow.
- Keep Git reads through gix. Do not add a git subprocess for display data.

## 10. Security, privacy, and platform constraints

The current app has a valuable isolation model: remote pages are not loaded in the Tauri app webview; Chromium is process-owned by Rust; agent CDP traffic is brokered over a private pipe; omp tool approvals govern agent actions. The implementation must preserve those protections.

- Continue using the private CDP pipe and broker. Never open a remote-debugging TCP port or expose the placeholder port beyond the existing agent broker.
- Rust remains the authority for browser processes, profile paths, download paths, import sources, shell paths, filesystem paths, permission policy, and cleanup. The webview sends registered session/page IDs and user input, not executable paths or policy.
- Use OS-native file and folder pickers through Rust. Validate project paths and symlinks with existing Rust rules.
- Never execute page HTML in the app webview. Keep CSP and navigation guard restrictions.
- Ensure profile directories and import snapshots use private permissions and atomic writes. Do not copy source credentials to a temp directory with broader permissions.
- Clear/reset must coordinate active pages and processes, stop profile use, remove only selected OMP Browser data, then relaunch cleanly. It must not remove downloaded files unless the user explicitly selects those files and confirms deletion.
- Existing kept storage is limited and has a last-close-wins behavior. Migration must preserve Local State, cookies, and local storage; be atomic and recoverable; verify the new profile opens before retiring old data. Do not reuse the old shared storage by copying whole live profiles into concurrent Chromium processes.
- Site and browser data remain local unless a specific user action sends selected context to the agent.
- Logs and error messages must redact URLs/query strings and profile data where they could contain tokens or private identifiers.

## 11. UX, accessibility, and localization

- Keep omp-desktop’s visual identity, spacing, type scale, dark/light theme, and window chrome. Match the reference browser’s clear tab, address, permission, download, profile, and error interactions.
- Keep persistent navigation and tool controls discoverable. Avoid a second toolbar or duplicated tab bar when switching between tools.
- Preserve focus when opening/closing a workbench tab; return focus to the origin control when it closes. New browser pages focus the address field; Terminal focuses xterm only after the PTY is ready.
- Keyboard users can operate every tab, menu, permission, dialog, list, browser control, file tree, and download action. Focus indicators remain visible.
- Screen readers receive labels and state announcements for active/loading tabs, browser load errors, downloads, permissions, import progress, shell startup, and file loading.
- Support reduced motion and high contrast. Do not communicate permission state by color alone.
- All app-owned UI strings use OMP_TR with English source strings and translations. Website/page text, Rust errors, and terminal output are not passed through OMP_TR.
- At narrow widths, collapse secondary controls into an overflow menu without hiding the active page title, origin, security state, or current tool.

## 12. Performance and reliability targets

Record a baseline before implementation and compare on all three OSes using representative small/large projects and at least one real Chromium-based browser. Candidate browser runtimes must use the same tasks and hardware profile.

Release targets:

- Selecting an already-open Workbench tool/page responds within 150 ms at p95, excluding a new process startup.
- Address-field typing and browser tab selection remain responsive with no main-thread task over 100 ms during normal navigation.
- Files tree open shows loading immediately and returns the first usable tree within 500 ms at p95 for a 5,000-entry project; large projects use bounded loading and visibly report truncation.
- Terminal shows its startup state within 100 ms and a usable prompt within 3 seconds at p95 on a warm shell, measured per platform. Cold shell startup is measured and reported separately.
- Browser cold start displays an actionable loading/error state immediately and produces its first usable page within 10 seconds at p95 on the reference test machine; do not extend omp’s browser RPC timeout without a measured reason.
- Import has bounded memory and does not block the UI. It yields progress and can be cancelled between categories/records.
- A browser crash, denied permission, missing keyring, unsupported import category, missing project, or shell error does not break another workbench tool.
- Resource usage is measured for 1, 5, and 10 pages, 3 concurrent OMP contexts, one large Files project, and one live terminal. Set explicit memory ceilings from the measured baseline before implementation exits the runtime-spike phase.

These are proposed acceptance budgets. If baseline measurement shows a budget is infeasible on a supported platform, revise it in this spec with measured evidence before implementation commits to the new target.

## 13. Runtime evaluation gate

Do not choose a new engine based only on familiarity or a single-machine benchmark. Keep the current Chromium path as the baseline and compare any candidate against it.

Critical pass/fail requirements:

- Windows, macOS, and Linux support with a maintainable packaging/update path.
- Persistent OMP profile, secure keychain integration, browser downloads and user-initiated upload picker.
- Full page interaction, IME, focus, clipboard, accessibility, and page permissions.
- Agent CDP operations remain brokered and scoped to the owning OMP context.
- Site credentials cannot be read through agent CDP/eval after user-initiated autofill.
- No remote page content runs in the Tauri app webview; no open debugging port.
- Can support one OMP-wide data profile with isolated page ownership and no last-close-wins corruption.

Score each passing candidate from 1–5 on: documented browser parity (30%), interaction/rendering quality and latency (20%), cross-platform delivery (15%), agent control and security (15%), profile/import/keychain support (10%), and maintenance/update cost (10%). A candidate with a critical failure is rejected regardless of total score. Select a different runtime only if it passes every critical gate and yields a material measured UX/performance improvement.

## 14. Delivery phases

1. **Architecture spike:** measure current browser/workbench, resolve shared-profile plus per-context ownership, prove credential isolation, compare runtime candidates, produce Windows/macOS/Linux findings and update ADR 0003.
2. **Workspace integration:** canonical route/state for Browser, Files, Terminal, Changes; make tool launch initialize data/runtime; unify terminal entry points; preserve quick File Preview.
3. **Browser core and profile:** browser tabs/chrome, persistent OMP profile, migration/reset, downloads, history, bookmarks, find, site permission UI, app integration.
4. **Secure data import:** source detection, preview, category imports, keychain support, dedupe/repeat, open tabs, compatible extensions with explicit approval.
5. **Agent parity and polish:** selected page context, localhost Ask for Changes, scoped history consent, accessibility/localization, performance gates, platform-specific review.
6. **Release readiness:** security review, migration/rollback rehearsal, test matrix, documentation, and a reviewed change log entry.

Each phase has its own reviewable diff and acceptance evidence. Do not advertise a feature as available before its platform and security checks pass.

## Implementation status (2026-11-30)

The workspace integration implements one per-session Workbench for Browser, Files, Terminal, and Changes. It removes the standalone Files surface and its separate width setting, routes Changes into the Workbench, and shares the terminal controller with terminal-only desktop tabs. `npm run build:frontend` passes on Linux. No runtime change was made. The runtime evaluation gate in section 13 and architecture spike in phase 1 of section 14 remain required before choosing a runtime or implementing profile persistence and browser-data import. Unit tests and Windows/macOS builds have not run; remaining browser parity requirements and platform acceptance evidence are not complete.

## 15. Acceptance criteria

### Unified workspace

- Every Browser, Files, Terminal, and Changes entry point focuses the same canonical workbench surface for the active context.
- Start-page Terminal displays a usable prompt or a visible, actionable failure. Repeated open actions do not spawn duplicate PTYs.
- Start-page Files and file suggestions open the canonical project Files workspace and load/select the target. No filesystem path is navigated as a browser URL.
- File Preview remains a fast read-only view and can route to Files. Changes routes to the existing Git Browser.
- Workbench/tool state survives hide/show and switching away/back while its desktop context remains open.
- Closing a desktop context cleans up its browser pages and terminal through the existing close lifecycle.

### Browser and profile

- All feature rows in sections 7–8 have a tested implementation or a visible, accurate unavailable state for that platform/runtime.
- OMP Browser profile survives app restart; clearing selected data clears only those categories. Full reset returns a clean profile.
- Existing browser data is never read or modified without an explicit import.
- Import preview shows only counts and metadata; repeated import merges/deduplicates; category failures are visible.
- Passwords are only stored in the OS credential service and are not readable by agent prompt/CDP/eval, screenshots, logs, or import preview.
- Website permission requests and history access are scoped, reviewable, and revocable.

### Quality

- All performance budgets in section 12 are measured on Windows, macOS, and Linux, with any adjustment recorded before release.
- Keyboard, screen-reader, contrast, and localization checks cover browser chrome, import, password manager, permission flows, downloads, Files, Terminal, and Changes.
- Security tests confirm no remote-debugging port, no page HTML execution in the app webview, no unapproved filesystem path, and no credential/history leakage.

## 16. Reference material

The reference is the current public ChatGPT Desktop browser in Work/Codex, not retired Atlas. Public availability and feature rollout can vary by plan, platform, and release; re-check before implementing each browser feature phase.

- [Using built-in browser in ChatGPT desktop](https://help.openai.com/en/articles/20001277-using-the-built-in-browser-in-the-chatgpt-desktop-app)
- [ChatGPT browser guide](https://learn.chatgpt.com/docs/browser?surface=app)
- [Manage browser and computer use in an enterprise workspace](https://help.openai.com/en/articles/20001510-manage-browser-and-computer-use-in-your-enterprise-workspace)
- [Managing ChatGPT desktop browser policies with MDM](https://help.openai.com/en/articles/20001535-managing-chatgpt-desktop-browser-policies-with-mdm)

The specification adapts those documented browser interactions to omp-desktop. It does not assert parity for unrelated ChatGPT functionality.
