/* design/terminal-panel.jsx — shared terminal views for the Browser Workbench
   and terminal-only desktop tabs. Hidden views stay mounted so each xterm
   keeps its output; app/use-terminal.jsx owns the xterm and mount callback. */

const { Icon: _TP_Icon } = window;
const {
  isExited: _TP_isExited, entryOf: _TP_entryOf, shellLabel: _TP_shellLabel,
} = window.OMP_TERMINAL;

function TerminalTabViews({ tabs, active, terminal }) {
  return (
    <>
      {tabs.map((t) => {
        const entry = _TP_entryOf(terminal.state, t.id);
        const exited = _TP_isExited(entry);
        const statusText = entry.error != null ? OMP_TR("failed to start")
          : exited ? OMP_TR("exited · Enter starts a new shell")
            : entry.open && entry.status?.state !== "running" ? OMP_TR("Starting shell…") : null;
        return (
          <div key={t.id} className="term-tab-host" hidden={t.id !== active}>
            <section className="term-panel term-full">
              <div className="term-head">
                <_TP_Icon name="terminal" size={11} color="var(--fg-3)" />
                <span className="term-head-shell">{_TP_shellLabel(entry.status?.shell)}</span>
                {t.path && <span className="term-head-cwd" title={t.path}>{t.path}</span>}
                {statusText && <span className="term-head-exited" role="status" title={entry.error ?? undefined}>{statusText}</span>}
              </div>
              <div className="term-trust" role="note">{OMP_TR("This terminal runs with your full operating system permissions. Agent approval rules do not apply.")}</div>
              <div className="term-body" ref={terminal.mountFor(t.id)}
                onContextMenu={(e) => { if (terminal.copySelection(t.id)) e.preventDefault(); }} />
            </section>
          </div>
        );
      })}
    </>
  );
}

Object.assign(window, { TerminalTabViews });
