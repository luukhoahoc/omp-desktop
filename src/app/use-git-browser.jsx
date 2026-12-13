/* app/use-git-browser.jsx — data flow of the Changes Workbench tool:
   the Rust `git_browser_*` commands (via OMP_BRIDGE.gitBrowser*) → panes.
   Rust does every git read; this hook holds the view state (browsed
   commit, selection, expanded dirs, changed-only, filter) and fetches.

   The Workbench keeps this hook mounted while its tool tab is inactive;
   `active` gates bridge reads while the selected Changes tab is visible.
   Status and log load in parallel; the file pane follows the selection
   (working-tree or commit variant by mode); a history click browses that
   commit (its touched files replace the tree, the first one is selected),
   and the working-tree row returns. The working tree refetches on refresh,
   after stage/discard, branch changes and finished edit/write cards; the log
   refetches on refresh and branch changes. View state is cached per desktop
   session and pruned when that session closes. Each fetch is tagged so only
   the newest lands and a previous file never shows under a new selection. */

const {
  changedDirs: _UGB_changedDirs, ancestorDirs: _UGB_ancestorDirs, firstFile: _UGB_firstFile,
  discardDeletes: _UGB_discardDeletes,
} = window.OMP_GIT_BROWSER;

const _UGB_NO_PROJECT = "this tab has no project folder";
const _UGB_VIEW_CACHE = new Map();

function _ugbView(sid, initialPath) {
  let view = _UGB_VIEW_CACHE.get(sid);
  if (!view) {
    view = { commitSha: null, selected: initialPath || null, expanded: new Set(), changedOnly: false, filter: "", worktreeSelected: null, expandedInit: false, commitPicked: null };
    _UGB_VIEW_CACHE.set(sid, view);
  }
  return view;
}

/** `{ value, error }` of a bridge result (`{ok, value | error}`, or null
 *  for a tab without a project folder). */
function _ugbResult(res) {
  if (!res) return { value: null, error: _UGB_NO_PROJECT };
  return res.ok ? { value: res.value, error: null } : { value: null, error: res.error };
}

/** `edits`: the count of finished edit/write cards (OMP_GIT_BROWSER
 *  `finishedEdits`); a rise means a file on disk changed. */
function useGitBrowser({ bridge, sessionId, sessionIds, active = true, initialPath, initialPathVersion, branch, edits, ship }) {
  const [nonce, setNonce] = React.useState(0);
  // A change refetches the log; with `edits`, the working tree too.
  const logTick = `${branch ?? ""}\0${nonce}`;
  const tick = `${logTick}\0${edits}`;
  const refresh = React.useCallback(() => setNonce(n => n + 1), []);
  const [staged, setStaged] = React.useState([]);
  const [remotes, setRemotes] = React.useState([]);
  const [shipBusy, setShipBusy] = React.useState(false);
  const [shipResult, setShipResult] = React.useState(null);

  const runShipAction = React.useCallback(async (kind, request, format) => {
    setShipBusy(true);
    try {
      const r = _ugbResult(await request());
      if (r.error) {
        setShipResult({ kind, ok: false, text: r.error, detail: null });
        return;
      }
      refresh();
      setShipResult({ kind, ok: true, text: format(r.value), detail: null });
    } catch (error) {
      setShipResult({ kind, ok: false, text: String(error?.message ?? error), detail: null });
    } finally {
      setShipBusy(false);
    }
  }, [refresh]);

  const shipCommit = React.useCallback(message =>
    runShipAction("commit", () => bridge.shipCommit(message),
      value => String(value?.sha ?? "").slice(0, 7)),
  [bridge, runShipAction]);
  const shipPush = React.useCallback(remote =>
    runShipAction("push", () => bridge.shipPush(remote),
      value => `${value?.branch ?? ""} → ${value?.remote ?? ""}`),
  [bridge, runShipAction]);
  const shipCreatePr = React.useCallback((title, body, draft) =>
    runShipAction("pullRequest", () => bridge.shipCreatePr(title, body, draft),
      value => `#${value?.number ?? ""} ${value?.url ?? ""}`),
  [bridge, runShipAction]);

  const sid = sessionId || "default";
  const [, setViewTick] = React.useState(0);
  const view = _ugbView(sid, initialPath);
  const updateView = React.useCallback((change) => {
    const prev = _ugbView(sid, initialPath);
    const patch = typeof change === "function" ? change(prev) : change;
    _UGB_VIEW_CACHE.set(sid, { ...prev, ...patch });
    setViewTick((tick) => tick + 1);
  }, [sid, initialPath]);
  const setCommitSha = React.useCallback(value => updateView(prev => ({ commitSha: typeof value === "function" ? value(prev.commitSha) : value })), [updateView]);
  const setSelected = React.useCallback(value => updateView(prev => ({ selected: typeof value === "function" ? value(prev.selected) : value })), [updateView]);
  const setExpanded = React.useCallback(value => updateView(prev => ({ expanded: typeof value === "function" ? value(prev.expanded) : value })), [updateView]);
  const setChangedOnly = React.useCallback(value => updateView(prev => ({ changedOnly: typeof value === "function" ? value(prev.changedOnly) : value })), [updateView]);
  const setFilter = React.useCallback(value => updateView(prev => ({ filter: typeof value === "function" ? value(prev.filter) : value })), [updateView]);
  const { commitSha, selected, expanded, changedOnly, filter } = view;
  const [status, setStatus] = React.useState({ value: null, error: null });
  const [log, setLog] = React.useState({ value: null, error: null });
  const [commit, setCommit] = React.useState({ sha: null, value: null, error: null });
  const [file, setFile] = React.useState({ key: null, value: null, error: null });
  const commitShaRef = React.useRef(commitSha);
  commitShaRef.current = commitSha;

  const idsKey = (sessionIds ?? []).join("\0");
  React.useEffect(() => {
    const ids = new Set(idsKey ? idsKey.split("\0") : []);
    for (const id of _UGB_VIEW_CACHE.keys()) if (!ids.has(id)) _UGB_VIEW_CACHE.delete(id);
  }, [idsKey]);

  const targetRef = React.useRef({ sid, version: initialPathVersion });
  React.useEffect(() => {
    const prev = targetRef.current;
    targetRef.current = { sid, version: initialPathVersion };
    if (prev.sid !== sid || prev.version === initialPathVersion) return;
    updateView({ commitSha: null, selected: initialPath ?? null, worktreeSelected: null, commitPicked: null });
  }, [sid, initialPathVersion, initialPath, updateView]);

  React.useEffect(() => {
    if (!active) return undefined;
    let current = true;
    bridge.gitBrowserStatus().then(res => {
      if (!current) return;
      const r = _ugbResult(res);
      setStatus(r);
      if (ship) setStaged(Array.isArray(r.value?.staged) ? r.value.staged : []);
      const tree = r.value?.tree;
      if (!tree) return;
      if (!_ugbView(sid, initialPath).expandedInit) {
        const open = _UGB_changedDirs(tree);
        updateView(prev => prev.expandedInit ? {} : { expanded: new Set([...prev.expanded, ...open]), expandedInit: true });
      }
      // Nothing picked yet (no initial path, or a discard deleted it):
      // the first changed file.
      if (commitShaRef.current) return;
      setSelected(prev => prev ?? _UGB_firstFile(tree, true)?.path ?? null);
    });
    return () => { current = false; };
  }, [bridge, tick, ship, active, sid, initialPath, updateView]);

  React.useEffect(() => {
    if (!active || !ship) return undefined;
    let current = true;
    bridge.shipRemotes().then(res => {
      if (!current) return;
      const r = _ugbResult(res);
      setRemotes(Array.isArray(r.value) ? r.value : []);
    }, () => {
      if (current) setRemotes([]);
    });
    return () => { current = false; };
  }, [bridge, ship, tick, active, sid]);

  React.useEffect(() => {
    if (!active) return undefined;
    let current = true;
    bridge.gitBrowserLog().then(res => {
      if (current) setLog(_ugbResult(res));
    });
    return () => { current = false; };
  }, [bridge, logTick, active, sid]);

  // Commit mode: the commit's touched files; the selection moves to the
  // first of them when the commit (not a refresh of it) arrives.
  React.useEffect(() => {
    if (!active || !commitSha) return undefined;
    let current = true;
    bridge.gitBrowserCommit(commitSha).then(res => {
      if (!current) return;
      const r = _ugbResult(res);
      setCommit({ sha: commitSha, ...r });
      const currentView = _ugbView(sid, initialPath);
      if (r.value && currentView.commitPicked !== commitSha) {
        updateView({ commitPicked: commitSha, selected: _UGB_firstFile(r.value.tree, false)?.path ?? null });
      }
    });
    return () => { current = false; };
  }, [bridge, commitSha, active, sid, initialPath, updateView]);

  // The file pane. Rust normalises the path (an edit card's absolute target
  // becomes project-relative): the selection takes the normalised one, and
  // `remapped` spares that rename its own refetch — only that one: it
  // carries the tick, so a refresh landing in the same batch still fetches.
  // A commit's file is fixed: only the working tree's follows the tick.
  const fileKey = selected ? `${commitSha ?? "@"}\0${selected}` : null;
  const fileTick = commitSha ? "" : tick;
  const remapped = React.useRef(null);
  React.useEffect(() => {
    if (!active || !selected) return undefined;
    const skip = remapped.current === `${fileKey}\0${fileTick}`;
    remapped.current = null;
    if (skip) return undefined;
    let current = true;
    const req = commitSha ? bridge.gitBrowserCommitFile(commitSha, selected) : bridge.gitBrowserFile(selected);
    req.then(res => {
      if (!current) return;
      const r = _ugbResult(res);
      const path = r.value?.path;
      if (path && path !== selected) {
        const key = `${commitSha ?? "@"}\0${path}`;
        remapped.current = `${key}\0${fileTick}`;
        setFile({ key, ...r });
        setSelected(path);
        setExpanded(prev => new Set([...prev, ..._UGB_ancestorDirs(path)]));
      } else {
        setFile({ key: fileKey, ...r });
      }
    });
    return () => { current = false; };
    // `fileKey` is `commitSha` + `selected`.
  }, [bridge, fileKey, fileTick, active, sid]);

  const toggleDir = React.useCallback(path => setExpanded(prev => {
    const next = new Set(prev);
    if (next.has(path)) next.delete(path); else next.add(path);
    return next;
  }), [setExpanded]);

  /** A history row: a commit sha browses it, "@" returns to the working
   *  tree and its selection. Browsing starts with no file selected until
   *  the commit names its touched files. */
  const browse = React.useCallback(id => {
    if (id === "@") {
      if (!commitSha) return;
      updateView({ commitPicked: null });
      setCommitSha(null);
      setSelected(_ugbView(sid, initialPath).worktreeSelected ?? _UGB_firstFile(status.value?.tree ?? null, true)?.path ?? null);
      return;
    }
    if (id === commitSha) return;
    if (!commitSha) updateView({ worktreeSelected: selected });
    setSelected(null);
    setCommitSha(id);
  }, [commitSha, selected, status.value, sid, initialPath, updateView]);

  const stage = React.useCallback(async path => {
    await bridge.workspaceAccept(path);
    refresh();
  }, [bridge, refresh]);

  // A file with no HEAD blob is deleted, not restored: confirm first, and
  // let the next status pick another file.
  const discard = React.useCallback(async (path, kind) => {
    const deletes = _UGB_discardDeletes(kind);
    if (deletes && !window.confirm(`Delete ${path}? It has no committed version — this cannot be undone.`)) return;
    await bridge.workspaceReject(path);
    if (deletes) setSelected(null);
    refresh();
  }, [bridge, refresh]);

  const browsing = commitSha && commit.sha === commitSha ? commit : null;
  const shownFile = fileKey && file.key === fileKey ? file : null;
  // Commit mode shows the commit's touched files, the working tree its own.
  const shownTree = commitSha ? browsing?.value : status.value;
  const shipState = ship ? {
    staged,
    remotes,
    busy: shipBusy,
    result: shipResult,
    commit: shipCommit,
    push: shipPush,
    createPr: shipCreatePr,
  } : null;
  return {
    status: status.value,
    log: log.value,
    commitSha,
    commit: browsing?.value ?? null,
    tree: shownTree?.tree ?? null,
    truncated: Boolean(shownTree?.truncated),
    // Status/log failures (e.g. not a git repository) replace the panes;
    // a commit or file failure shows in its own pane.
    error: status.error ?? log.error ?? null,
    commitError: browsing?.error ?? null,
    file: shownFile?.value ?? null,
    fileError: shownFile?.error ?? null,
    selected, expanded, changedOnly, filter,
    select: setSelected, toggleDir, setChangedOnly, setFilter, browse, refresh, stage, discard,
    ship: shipState,
  };
}

Object.assign(window, { useGitBrowser });
