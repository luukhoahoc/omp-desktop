# Browser Workbench glossary

These terms are used by the browser parity specification and its implementation.

| Term | Definition |
|---|---|
| Browser Workbench | The unified docked surface containing browser page tabs and the canonical Files, Terminal, and Changes tool tabs. |
| Browser page tab | A website page owned by an OMP desktop context and shown in the Browser Workbench. |
| OMP Browser profile | The persistent OMP-managed store for browser data. It is isolated from Chrome, Edge, Firefox, Brave, and Safari profiles. |
| OMP context | The desktop conversation/session context that owns a set of browser pages and per-context workbench state. |
| Page ownership | The mapping between a page and the OMP context allowed to display or automate it. It prevents implicit cross-context agent access. |
| Canonical tool surface | The one state-owning Files, Terminal, or Changes view to which every entry point routes. |
| Files workspace | The project-scoped file tree and file interaction surface in the Workbench. It owns the full file workflow. |
| File Preview | The separate, quick, read-only view for one file. It may route to the Files workspace, but is not a second file manager. |
| Terminal controller | The per-context owner of terminal UI state and PTY lifecycle used by both docked and terminal-only layouts. |
| Terminal-only desktop tab | A full-window layout for a terminal, using the same terminal controller and lifecycle as the docked Terminal tab. |
| Changes | The canonical Git Browser view for working-tree changes, diffs, history, and existing repository actions. |
| Browser data import | A user-initiated, one-time copy of selected categories from another browser profile into the OMP Browser profile. |
| Import source | A supported, detected browser and profile from which the user may choose data to copy. |
| Import category | One selectable data type: bookmarks, history, cookies/sessions, passwords, autofill, compatible extensions, or open tabs. |
| Merge/dedupe | Combining imported records with OMP Browser data while identifying equivalent records and avoiding duplicate entries. |
| Site permission | A per-origin allow, deny, or ask decision for a capability requested by a website. |
| Agent history consent | A distinct user approval that allows an agent request to inspect a bounded portion of browser history. It grants no access to credentials. |
| Credential boundary | The enforced separation that keeps passwords out of the prompt, transcript, logs, screenshots, page context, and agent CDP/eval results. |
| Runtime spike | A measured prototype comparing the current Chromium path with candidate runtimes against cross-platform feature, performance, security, and packaging gates. |
| Workbench entry point | Any toolbar, rail, command, shortcut, start-page tile, file link, or menu action that opens a canonical tool. |
| Full profile reset | A confirmed action that clears OMP Browser profile data. Downloaded files are excluded unless selected separately. |

## Naming rules

- Use **Browser Workbench** for the unified UI and **OMP Browser profile** for persistent browser data.
- Use **Browser page tab** for a website and **tool tab** for Files, Terminal, or Changes.
- Use **Files workspace** for the canonical file surface and **File Preview** only for the quick read-only view.
- Use **Terminal controller** for the shared owner of terminal state. Do not describe the old drawer as another terminal.
- Use **import** for one-time copy. Use **sync** only for an explicitly designed ongoing two-way synchronization feature; this specification does not include sync.
