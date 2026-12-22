// CozyDo — Manifest V3 Chrome Window & Session Bridge
// Includes fixes for:
// 1. windows.onRemoved -> chrome.sessions.getRecentlyClosed matching + 1-tab Ctrl+W session.tab standalone window rescue
// 2. chrome.sessions.restore() & chrome.windows.create() Tab Groups + Pinned Tabs metadata backup & re-application
// 3. Cold-start window adoption & extra blank startup window deduplication
// 4. Cooperative Windows 11 foreground focus hints to CozyDo.Host (AllowSetForegroundWindow / SetForegroundWindow)
// 5. Persistent connectNative() port keeping MV3 service worker responsive with automatic reconnection

const NATIVE_HOST_NAME = 'com.cozydo.chromebridge';
const STORAGE_KEY = 'cozydo_bridge_state_v1';

let nativePort = null;
let hostConnected = false;
let reconnectTimer = null;

/**
 * workspaceCache mirrors CozyDo's project list for popup + right-click context menus.
 * bindings maps projectId -> {
 *   windowId: number | null,
 *   lastTabs: Array<{ tabId, title, url, favIconUrl, pinned, active, groupKey }>,
 *   lastTabGroups: Array<{ groupKey, title, color, collapsed }>,
 *   lastBounds: { left, top, width, height, state } | null,
 *   lastSessionId: string | null,
 *   lastClosedWasTabSession: boolean,
 *   autoSyncToLinks: boolean
 * }
 */
let workspaceCache = {
  activeProjectId: 'honey-hill',
  projects: [],
};
let bindings = {};

const closingWindows = new Set();
const syncTimers = new Map();
const inFlightRestores = new Set();
let stateLoadedPromise = null;

function ensureStateLoaded() {
  if (!stateLoadedPromise) {
    stateLoadedPromise = (async () => {
      try {
        const stored = await chrome.storage.local.get(STORAGE_KEY);
        const data = stored[STORAGE_KEY];
        if (data && typeof data === 'object') {
          if (data.bindings && typeof data.bindings === 'object') {
            bindings = data.bindings;
          }
          if (data.workspaceCache && typeof data.workspaceCache === 'object') {
            workspaceCache = data.workspaceCache;
          }
        }
      } catch {
        // Ignore storage load failures
      }
      await verifyLiveAttachedWindows();
    })();
  }
  return stateLoadedPromise;
}

async function persistLocalState() {
  try {
    await chrome.storage.local.set({
      [STORAGE_KEY]: {
        bindings,
        workspaceCache,
      },
    });
  } catch {
    // Ignore storage write errors
  }
}

function isHttpUrl(url) {
  return typeof url === 'string' && (/^https?:\/\//i.test(url));
}

function isBlankNewTabUrl(url) {
  if (!url) return true;
  const lower = url.toLowerCase();
  return (
    lower === 'chrome://newtab/' ||
    lower === 'chrome://newtab' ||
    lower === 'about:blank' ||
    lower.startsWith('chrome://startpageshared')
  );
}

function normalizeUrl(url) {
  if (!url || typeof url !== 'string') return '';
  return url.trim().replace(/\/+$/, '');
}

function findProjectIdByWindowId(windowId) {
  if (typeof windowId !== 'number') return null;
  for (const [projectId, b] of Object.entries(bindings)) {
    if (b && b.windowId === windowId) {
      return projectId;
    }
  }
  return null;
}

async function safeGetWindow(windowId, populate = true) {
  if (typeof windowId !== 'number') return null;
  try {
    const win = await chrome.windows.get(windowId, { populate });
    if (!win || win.incognito || win.type !== 'normal') return null;
    return win;
  } catch {
    return null;
  }
}

async function listOpenWindowsSummary() {
  try {
    const wins = await chrome.windows.getAll({ populate: true, windowTypes: ['normal'] });
    const list = [];
    for (const w of wins) {
      if (w.incognito || typeof w.id !== 'number') continue;
      const tabs = Array.isArray(w.tabs) ? w.tabs : [];
      const activeTab = tabs.find((t) => t.active) || tabs[0];
      const title =
        (activeTab && (activeTab.title || activeTab.url)) ||
        `Chrome Window (${tabs.length} tab${tabs.length === 1 ? '' : 's'})`;
      list.push({
        windowId: w.id,
        attachedProjectId: findProjectIdByWindowId(w.id),
        tabCount: tabs.length,
        title,
        focused: Boolean(w.focused),
      });
    }
    return list;
  } catch {
    return [];
  }
}

async function verifyLiveAttachedWindows() {
  const wins = await chrome.windows.getAll({ populate: true, windowTypes: ['normal'] }).catch(() => []);
  const liveIds = new Set(wins.filter((w) => !w.incognito && typeof w.id === 'number').map((w) => w.id));
  let changed = false;

  for (const b of Object.values(bindings)) {
    if (b && typeof b.windowId === 'number' && !liveIds.has(b.windowId)) {
      b.windowId = null;
      changed = true;
    }
  }

  if (changed) {
    await persistLocalState();
  }
}

function sendNative(msg) {
  if (!nativePort) {
    connectToNativeHost();
  }
  if (!nativePort) return false;

  try {
    nativePort.postMessage(msg);
    return true;
  } catch {
    return false;
  }
}

let reconnectDelayMs = 3500;

function scheduleReconnect() {
  if (reconnectTimer) return;
  const delay = reconnectDelayMs;
  reconnectDelayMs = Math.min(15000, Math.round(reconnectDelayMs * 1.5));
  reconnectTimer = setTimeout(() => {
    reconnectTimer = null;
    connectToNativeHost();
  }, delay);
}

function connectToNativeHost() {
  if (nativePort) return;

  try {
    const port = chrome.runtime.connectNative(NATIVE_HOST_NAME);
    nativePort = port;

    port.onMessage.addListener((msg) => {
      void handleNativeMessage(msg);
    });

    port.onDisconnect.addListener(() => {
      void chrome.runtime.lastError; // Clear unchecked runtime.lastError
      nativePort = null;
      hostConnected = false;
      broadcastPopupState();
      scheduleReconnect();
    });

    void (async () => {
      await ensureStateLoaded();
      const openWindows = await listOpenWindowsSummary();
      sendNative({
        type: 'ext.hello',
        extensionId: chrome.runtime.id,
        openWindows,
      });
    })();
  } catch {
    nativePort = null;
    hostConnected = false;
    scheduleReconnect();
  }
}

async function handleNativeMessage(msg) {
  if (!msg || typeof msg !== 'object') return;
  await ensureStateLoaded();

  switch (msg.type) {
    case 'host.status':
    case 'host.pong': {
      hostConnected = Boolean(msg.hostConnected);
      if (hostConnected) {
        reconnectDelayMs = 3500;
        const openWindows = await listOpenWindowsSummary();
        sendNative({ type: 'ext.windows', openWindows });
      }
      broadcastPopupState();
      break;
    }

    case 'host.workspace': {
      hostConnected = true;
      workspaceCache = {
        activeProjectId: msg.activeProjectId || workspaceCache.activeProjectId,
        projects: Array.isArray(msg.projects) ? msg.projects : [],
      };

      // Hydrate any persisted project chromeSession metadata that the worker didn't have yet
      for (const p of workspaceCache.projects) {
        const cs = p.chromeSession;
        if (!cs || !cs.isAttached) continue;
        if (!bindings[p.id]) {
          bindings[p.id] = {
            windowId: typeof cs.liveWindowId === 'number' ? cs.liveWindowId : null,
            lastTabs: Array.isArray(cs.tabs) ? cs.tabs : [],
            lastTabGroups: Array.isArray(cs.tabGroups) ? cs.tabGroups : [],
            lastBounds: cs.bounds || null,
            lastSessionId: cs.lastSessionId || null,
            lastClosedWasTabSession: Boolean(cs.lastClosedWasTabSession),
            autoSyncToLinks: cs.autoSyncToLinks !== false,
          };
        } else {
          bindings[p.id].autoSyncToLinks = cs.autoSyncToLinks !== false;
          if (!bindings[p.id].lastTabs?.length && Array.isArray(cs.tabs) && cs.tabs.length > 0) {
            bindings[p.id].lastTabs = cs.tabs;
          }
          if (!bindings[p.id].lastTabGroups?.length && Array.isArray(cs.tabGroups) && cs.tabGroups.length > 0) {
            bindings[p.id].lastTabGroups = cs.tabGroups;
          }
          if (!bindings[p.id].lastSessionId && cs.lastSessionId) {
            bindings[p.id].lastSessionId = cs.lastSessionId;
            bindings[p.id].lastClosedWasTabSession = Boolean(cs.lastClosedWasTabSession);
          }
        }
      }

      await verifyLiveAttachedWindows();
      await persistLocalState();
      await rebuildContextMenus();

      // Push fresh live snapshots for any currently open attached windows
      for (const [pid, b] of Object.entries(bindings)) {
        if (b && typeof b.windowId === 'number') {
          await captureAndPushWindowSnapshot(pid, b.windowId);
        }
      }
      broadcastPopupState();
      break;
    }

    case 'cmd.listWindows': {
      const openWindows = await listOpenWindowsSummary();
      sendNative({ type: 'ext.windows', openWindows });
      break;
    }

    case 'cmd.attachWindow': {
      if (msg.projectId && typeof msg.windowId === 'number') {
        await attachWindowToProject(msg.projectId, msg.windowId, msg.autoSyncToLinks !== false);
      }
      break;
    }

    case 'cmd.detachWindow': {
      if (msg.projectId) {
        await detachProjectWindow(msg.projectId, false);
      }
      break;
    }

    case 'cmd.openOrRestoreWindow': {
      await openOrRestoreProjectWindow(msg);
      break;
    }

    case 'cmd.adoptColdStart': {
      await adoptColdStartWindow(msg);
      break;
    }

    case 'cmd.closeWindow': {
      await closeAttachedWindow(msg.projectId, msg.windowId);
      break;
    }

    case 'cmd.openTab': {
      await openTabInProject(msg.projectId, msg.windowId, msg.url);
      break;
    }

    case 'cmd.activateTab': {
      await activateTabInProject(msg.projectId, msg.windowId, msg.tabId, msg.titleHint);
      break;
    }

    case 'cmd.closeTab': {
      await closeTabInProject(msg.tabId);
      break;
    }

    case 'cmd.dedupeTabs': {
      await dedupeWindowTabs(msg.projectId, msg.windowId);
      break;
    }
  }
}

async function attachWindowToProject(projectId, windowId, autoSyncToLinks = true) {
  const win = await safeGetWindow(windowId, true);
  if (!win) {
    sendNative({ type: 'ext.toast', message: 'Selected Chrome window is no longer open.' });
    return false;
  }

  // Detach this windowId from any other project first so 1 window belongs to at most 1 project
  for (const [otherPid, b] of Object.entries(bindings)) {
    if (otherPid !== projectId && b && b.windowId === windowId) {
      b.windowId = null;
      sendNative({
        type: 'ext.windowSnapshot',
        projectId: otherPid,
        liveWindowId: null,
        isAttached: false,
        preserveTabsIfEmpty: true,
      });
    }
  }

  bindings[projectId] = {
    windowId,
    lastTabs: bindings[projectId]?.lastTabs || [],
    lastTabGroups: bindings[projectId]?.lastTabGroups || [],
    lastBounds: extractBounds(win),
    lastSessionId: null,
    lastClosedWasTabSession: false,
    autoSyncToLinks,
  };

  await captureAndPushWindowSnapshot(projectId, windowId);
  const projName = workspaceCache.projects.find((p) => p.id === projectId)?.name || 'project';
  sendNative({ type: 'ext.toast', message: `Attached Chrome window to "${projName}"` });
  broadcastPopupState();
  return true;
}

async function detachProjectWindow(projectId, notifyHost = true) {
  delete bindings[projectId];
  await persistLocalState();
  const openWindows = await listOpenWindowsSummary();
  sendNative({ type: 'ext.windows', openWindows });
  if (notifyHost) {
    sendNative({ type: 'ext.windowDetached', projectId });
  }
  broadcastPopupState();
}

function extractBounds(win) {
  if (!win) return null;
  return {
    left: typeof win.left === 'number' ? win.left : 80,
    top: typeof win.top === 'number' ? win.top : 60,
    width: typeof win.width === 'number' && win.width > 120 ? win.width : 1280,
    height: typeof win.height === 'number' && win.height > 120 ? win.height : 860,
    state: win.state || 'normal',
  };
}

function buildCreateBounds(bounds) {
  if (!bounds || typeof bounds !== 'object') return {};
  if (bounds.state === 'maximized') {
    return { state: 'maximized' };
  }
  const out = {};
  if (typeof bounds.left === 'number') out.left = bounds.left;
  if (typeof bounds.top === 'number') out.top = bounds.top;
  if (typeof bounds.width === 'number' && bounds.width >= 300) out.width = bounds.width;
  if (typeof bounds.height === 'number' && bounds.height >= 240) out.height = bounds.height;
  return out;
}

async function snapshotWindowState(windowId) {
  const win = await safeGetWindow(windowId, true);
  if (!win) return null;

  let rawGroups = [];
  try {
    rawGroups = await chrome.tabGroups.query({ windowId });
  } catch {
    rawGroups = [];
  }

  const groupIdToKey = new Map();
  const tabGroups = [];
  rawGroups.forEach((g, idx) => {
    const key = `grp-${idx}-${(g.title || g.color || 'group').replace(/[^a-z0-9]/gi, '').slice(0, 12)}`;
    groupIdToKey.set(g.id, key);
    tabGroups.push({
      groupKey: key,
      title: g.title || '',
      color: g.color || 'grey',
      collapsed: Boolean(g.collapsed),
    });
  });

  const rawTabs = Array.isArray(win.tabs) ? win.tabs : [];
  const tabs = rawTabs.map((t) => {
    const url = t.pendingUrl || t.url || '';
    const hasGroup = typeof t.groupId === 'number' && t.groupId >= 0 && groupIdToKey.has(t.groupId);
    return {
      tabId: typeof t.id === 'number' ? t.id : 0,
      title: t.title || url || 'New Tab',
      url,
      favIconUrl: t.favIconUrl && /^https?:\/\//i.test(t.favIconUrl) ? t.favIconUrl : null,
      pinned: Boolean(t.pinned),
      active: Boolean(t.active),
      groupKey: hasGroup ? groupIdToKey.get(t.groupId) : null,
    };
  });

  return {
    bounds: extractBounds(win),
    tabs,
    tabGroups,
  };
}

async function captureAndPushWindowSnapshot(projectId, windowId) {
  if (closingWindows.has(windowId)) return;

  const snap = await snapshotWindowState(windowId);
  if (!snap) return;

  const b = bindings[projectId] || {
    windowId,
    lastTabs: [],
    lastTabGroups: [],
    lastBounds: null,
    lastSessionId: null,
    lastClosedWasTabSession: false,
    autoSyncToLinks: true,
  };

  b.windowId = windowId;
  b.lastBounds = snap.bounds;

  // Never overwrite lastTabs with an empty array when the very last tab just closed
  if (snap.tabs.length > 0) {
    // Keep non-blank tabs if available, or store current tab list
    const nonBlankCount = snap.tabs.filter((t) => !isBlankNewTabUrl(t.url)).length;
    if (nonBlankCount > 0 || b.lastTabs.length === 0) {
      b.lastTabs = snap.tabs;
      b.lastTabGroups = snap.tabGroups;
    } else {
      // Update live tabIds on blank newtab without losing if needed, actually if user genuinely only has newtab open, show it live:
      b.lastTabs = snap.tabs;
      b.lastTabGroups = snap.tabGroups;
    }
  }

  bindings[projectId] = b;
  await persistLocalState();

  const openWindows = await listOpenWindowsSummary();
  sendNative({
    type: 'ext.windowSnapshot',
    projectId,
    liveWindowId: windowId,
    isAttached: true,
    lastSessionId: '',
    lastClosedWasTabSession: false,
    bounds: snap.bounds,
    tabs: snap.tabs,
    tabGroups: snap.tabGroups,
    openWindows,
  });
  broadcastPopupState();
}

function scheduleWindowSync(windowId, delayMs = 90) {
  if (typeof windowId !== 'number' || closingWindows.has(windowId)) return;
  const projectId = findProjectIdByWindowId(windowId);
  if (!projectId) return;

  if (syncTimers.has(windowId)) {
    clearTimeout(syncTimers.get(windowId));
  }
  syncTimers.set(
    windowId,
    setTimeout(() => {
      syncTimers.delete(windowId);
      void captureAndPushWindowSnapshot(projectId, windowId);
    }, delayMs)
  );
}

// Fix #1: Match closed window (or 1-tab Ctrl+W closed tab) to Chrome's sessionId in chrome.sessions
function scoreUrlOverlap(expectedTabs, candidateTabs) {
  const expected = expectedTabs.map((t) => normalizeUrl(t.url)).filter((u) => u && !isBlankNewTabUrl(u));
  const candidate = candidateTabs.map((t) => normalizeUrl(t.url)).filter((u) => u && !isBlankNewTabUrl(u));
  if (expected.length === 0 || candidate.length === 0) return 0;

  const remaining = [...candidate];
  let matches = 0;
  for (const u of expected) {
    const idx = remaining.indexOf(u);
    if (idx !== -1) {
      matches++;
      remaining.splice(idx, 1);
    }
  }

  if (matches === 0) return 0;
  const sizeDiff = Math.abs(expected.length - candidate.length);
  return matches * 10 - sizeDiff * 2;
}

async function resolveClosedWindowSession(closedWindowId, preservedTabs) {
  const nonBlankPreserved = (preservedTabs || []).filter((t) => !isBlankNewTabUrl(t.url));
  if (nonBlankPreserved.length === 0) {
    return { sessionId: null, wasTabSession: false };
  }

  const claimedIds = new Set(
    Object.values(bindings)
      .map((b) => b?.lastSessionId)
      .filter(Boolean)
  );

  // Try twice (160ms, then +260ms) in case Chromium's SessionService commits asynchronously under load
  for (const waitMs of [160, 260]) {
    await new Promise((r) => setTimeout(r, waitMs));

    let recent = [];
    try {
      recent = await chrome.sessions.getRecentlyClosed({ maxResults: 12 });
    } catch {
      return { sessionId: null, wasTabSession: false };
    }

    // 1. Check closed window entries first
    let bestWinSessionId = null;
    let bestWinScore = 0;
    for (const entry of recent) {
      if (!entry.window || !entry.window.sessionId) continue;
      if (claimedIds.has(entry.window.sessionId)) continue;
      const score = scoreUrlOverlap(nonBlankPreserved, entry.window.tabs || []);
      if (score > bestWinScore) {
        bestWinScore = score;
        bestWinSessionId = entry.window.sessionId;
      }
    }

    if (bestWinSessionId && bestWinScore > 0) {
      return { sessionId: bestWinSessionId, wasTabSession: false };
    }

    // 2. Fix #1 (1-Tab Window Ctrl+W Trap): Check if a 1-tab window was recorded as entry.tab
    if (nonBlankPreserved.length === 1) {
      const targetUrl = normalizeUrl(nonBlankPreserved[0].url);
      for (const entry of recent) {
        if (!entry.tab || !entry.tab.sessionId) continue;
        if (claimedIds.has(entry.tab.sessionId)) continue;
        const tabUrl = normalizeUrl(entry.tab.url);
        if (tabUrl === targetUrl || entry.tab.windowId === closedWindowId) {
          return { sessionId: entry.tab.sessionId, wasTabSession: true };
        }
      }
    }
  }

  return { sessionId: null, wasTabSession: false };
}

// Fix #2: Verify & re-apply Pinned states and Tab Groups if dropped by chrome.sessions.restore()
// or after fallback chrome.windows.create()
async function ensurePinnedAndTabGroups(windowId, expectedTabs, expectedGroups) {
  if (!Array.isArray(expectedTabs) || expectedTabs.length === 0) return;

  // Allow Chromium session restoration internals to settle first
  await new Promise((r) => setTimeout(r, 160));

  const win = await safeGetWindow(windowId, true);
  if (!win || !Array.isArray(win.tabs)) return;

  const liveTabs = win.tabs;

  // 1. Re-apply any missing pinned tab states
  for (let i = 0; i < Math.min(liveTabs.length, expectedTabs.length); i++) {
    const live = liveTabs[i];
    const exp = expectedTabs[i];
    if (exp.pinned && !live.pinned && typeof live.id === 'number') {
      try {
        await chrome.tabs.update(live.id, { pinned: true });
      } catch {
        // Ignore individual tab pin failure
      }
    }
  }

  // 2. Re-apply Tab Groups if expectedGroups exist and tabs spilled out ungrouped
  if (!Array.isArray(expectedGroups) || expectedGroups.length === 0) return;

  const refreshedWin = await safeGetWindow(windowId, true);
  if (!refreshedWin || !Array.isArray(refreshedWin.tabs)) return;

  for (const grp of expectedGroups) {
    if (!grp.groupKey) continue;
    const targetTabIds = [];

    for (let i = 0; i < Math.min(refreshedWin.tabs.length, expectedTabs.length); i++) {
      const exp = expectedTabs[i];
      const live = refreshedWin.tabs[i];
      if (exp.groupKey === grp.groupKey && typeof live.id === 'number') {
        // Only group if Chromium didn't already restore a valid tab group on this tab
        if (typeof live.groupId !== 'number' || live.groupId < 0) {
          targetTabIds.push(live.id);
        }
      }
    }

    if (targetTabIds.length > 0) {
      try {
        const newGroupId = await chrome.tabs.group({
          createProperties: { windowId },
          tabIds: targetTabIds,
        });
        await chrome.tabGroups.update(newGroupId, {
          title: grp.title || '',
          color: grp.color || 'grey',
          collapsed: Boolean(grp.collapsed),
        });
      } catch {
        // Ignore tabGroup API failures on unsupported window states
      }
    }
  }
}

async function raiseAndFocusChromeWindow(windowId, titleHint) {
  const win = await safeGetWindow(windowId, true);
  if (!win) return;

  const updateProps = { focused: true };
  if (win.state === 'minimized') {
    updateProps.state = 'normal';
  }
  await chrome.windows.update(windowId, updateProps).catch(() => {});

  const activeTab = (win.tabs || []).find((t) => t.active) || (win.tabs || [])[0];
  const resolvedHint = titleHint || activeTab?.title || '';
  // Fix #4: Ask CozyDo.Host (which owns Win32 foreground permission on click) to focus Chrome's HWND
  sendNative({ type: 'ext.focusWindow', titleHint: resolvedHint });
}

async function openOrRestoreProjectWindow(cmd) {
  const projectId = cmd.projectId;
  if (!projectId || inFlightRestores.has(projectId)) return;
  inFlightRestores.add(projectId);

  try {
    const b = bindings[projectId] || {
      windowId: typeof cmd.liveWindowId === 'number' ? cmd.liveWindowId : null,
      lastTabs: Array.isArray(cmd.fallbackTabs) ? cmd.fallbackTabs : [],
      lastTabGroups: Array.isArray(cmd.tabGroups) ? cmd.tabGroups : [],
      lastBounds: cmd.bounds || null,
      lastSessionId: cmd.lastSessionId || null,
      lastClosedWasTabSession: Boolean(cmd.lastClosedWasTabSession),
      autoSyncToLinks: true,
    };

    // Step 1: If the attached window is ALREADY open, just focus/unminimize it — zero duplication!
    const candidateWinId = b.windowId ?? (typeof cmd.liveWindowId === 'number' ? cmd.liveWindowId : null);
    if (typeof candidateWinId === 'number') {
      const existingWin = await safeGetWindow(candidateWinId, true);
      if (existingWin) {
        b.windowId = existingWin.id;
        bindings[projectId] = b;
        await raiseAndFocusChromeWindow(existingWin.id);
        await captureAndPushWindowSnapshot(projectId, existingWin.id);
        return;
      }
    }

    const expectedTabs =
      Array.isArray(cmd.fallbackTabs) && cmd.fallbackTabs.length > 0
        ? cmd.fallbackTabs
        : b.lastTabs || [];
    const expectedGroups =
      Array.isArray(cmd.tabGroups) && cmd.tabGroups.length > 0
        ? cmd.tabGroups
        : b.lastTabGroups || [];
    const targetBounds = cmd.bounds || b.lastBounds;

    // Step 2: Try exact Ctrl+Shift+T session restore via chrome.sessions.restore(sessionId)
    const sessionId = b.lastSessionId || cmd.lastSessionId || null;
    b.lastSessionId = null;
    b.lastClosedWasTabSession = false;

    let restoredWinId = null;

    if (sessionId) {
      try {
        const restored = await chrome.sessions.restore(sessionId);
        if (restored?.window && typeof restored.window.id === 'number') {
          restoredWinId = restored.window.id;
        } else if (restored?.tab && typeof restored.tab.id === 'number') {
          // Fix #1: 1-tab window closed via Ctrl+W restored as session.tab!
          // Check if Chrome placed it inside another multi-tab or already-attached window.
          const hostWin = await safeGetWindow(restored.tab.windowId, true);
          const attachedOwner = hostWin ? findProjectIdByWindowId(hostWin.id) : null;
          const hasOtherTabs = hostWin && Array.isArray(hostWin.tabs) && hostWin.tabs.length > 1;

          if (!hostWin || hasOtherTabs || (attachedOwner && attachedOwner !== projectId)) {
            const dedicatedWin = await chrome.windows.create({
              tabId: restored.tab.id,
              focused: true,
              ...buildCreateBounds(targetBounds),
            });
            restoredWinId = dedicatedWin?.id ?? null;
          } else {
            restoredWinId = hostWin.id;
          }
        }
      } catch {
        // sessionId expired (>25 closed items or browser restarted) -> fall through to Step 3
        restoredWinId = null;
      }
    }

    // Step 3: Fallback snapshot creation when sessionId was unavailable or expired
    if (typeof restoredWinId !== 'number') {
      const urls = expectedTabs.map((t) => t.url).filter(isHttpUrl);
      const createOpts = {
        focused: true,
        ...buildCreateBounds(targetBounds),
      };
      if (urls.length > 0) {
        createOpts.url = urls;
      }

      const created = await chrome.windows.create(createOpts);
      restoredWinId = created?.id ?? null;
    }

    if (typeof restoredWinId === 'number') {
      b.windowId = restoredWinId;
      bindings[projectId] = b;

      await ensurePinnedAndTabGroups(restoredWinId, expectedTabs, expectedGroups);
      await raiseAndFocusChromeWindow(restoredWinId);
      await captureAndPushWindowSnapshot(projectId, restoredWinId);
    }
  } finally {
    inFlightRestores.delete(projectId);
  }
}

// Fix #3: Cold-start window adoption when chrome.exe was launched fresh by CozyDo.Host
async function adoptColdStartWindow(cmd) {
  const projectId = cmd.projectId;
  if (!projectId) return;

  const expectedTabs = Array.isArray(cmd.expectedTabs) ? cmd.expectedTabs : [];
  const expectedGroups = Array.isArray(cmd.tabGroups) ? cmd.tabGroups : [];

  const wins = await chrome.windows.getAll({ populate: true, windowTypes: ['normal'] }).catch(() => []);
  const normalWins = wins.filter((w) => !w.incognito && typeof w.id === 'number');
  if (normalWins.length === 0) return;

  let bestWin = null;
  let bestScore = -1;
  const blankStartupWins = [];

  for (const w of normalWins) {
    if (findProjectIdByWindowId(w.id)) continue;
    const tabs = Array.isArray(w.tabs) ? w.tabs : [];

    if (tabs.length === 1 && isBlankNewTabUrl(tabs[0].pendingUrl || tabs[0].url)) {
      blankStartupWins.push(w);
    }

    const score = scoreUrlOverlap(
      expectedTabs,
      tabs.map((t) => ({ url: t.pendingUrl || t.url || '' }))
    );
    if (score > bestScore) {
      bestScore = score;
      bestWin = w;
    }
  }

  const targetWin = (bestScore > 0 && bestWin) ? bestWin : (blankStartupWins[0] || normalWins[0]);
  if (!targetWin) return;

  // If Chrome spawned an extra blank 1-tab startup window alongside our matched target window, close the extra blank window
  for (const blankWin of blankStartupWins) {
    if (blankWin.id !== targetWin.id && normalWins.length > 1) {
      await chrome.windows.remove(blankWin.id).catch(() => {});
    }
  }

  bindings[projectId] = {
    windowId: targetWin.id,
    lastTabs: expectedTabs,
    lastTabGroups: expectedGroups,
    lastBounds: extractBounds(targetWin),
    lastSessionId: null,
    lastClosedWasTabSession: false,
    autoSyncToLinks: bindings[projectId]?.autoSyncToLinks ?? true,
  };

  await ensurePinnedAndTabGroups(targetWin.id, expectedTabs, expectedGroups);
  await raiseAndFocusChromeWindow(targetWin.id);
  await captureAndPushWindowSnapshot(projectId, targetWin.id);
}

async function closeAttachedWindow(projectId, windowId) {
  const targetId = typeof windowId === 'number' ? windowId : bindings[projectId]?.windowId;
  if (typeof targetId !== 'number') return;

  // Snapshot final tabs & groups BEFORE closing so we never lose a single tab
  if (projectId) {
    const preClose = await snapshotWindowState(targetId);
    if (preClose && bindings[projectId]) {
      if (preClose.tabs.length > 0) {
        bindings[projectId].lastTabs = preClose.tabs;
        bindings[projectId].lastTabGroups = preClose.tabGroups;
      }
      bindings[projectId].lastBounds = preClose.bounds;
    }
  }

  closingWindows.add(targetId);
  await chrome.windows.remove(targetId).catch(() => {
    closingWindows.delete(targetId);
  });
}

async function openTabInProject(projectId, windowId, url) {
  const targetWinId = typeof windowId === 'number' ? windowId : bindings[projectId]?.windowId;
  const win = typeof targetWinId === 'number' ? await safeGetWindow(targetWinId, false) : null;

  if (win) {
    const createdTab = await chrome.tabs.create({
      windowId: win.id,
      url: url || 'chrome://newtab/',
      active: true,
    });
    await raiseAndFocusChromeWindow(win.id, createdTab?.title || '');
    scheduleWindowSync(win.id, 60);
  } else {
    // Window is closed -> create a new attached window with this URL
    const createdWin = await chrome.windows.create({
      url: url || 'chrome://newtab/',
      focused: true,
    });
    if (createdWin && typeof createdWin.id === 'number' && projectId) {
      await attachWindowToProject(projectId, createdWin.id, bindings[projectId]?.autoSyncToLinks ?? true);
      await raiseAndFocusChromeWindow(createdWin.id);
    }
  }
}

async function activateTabInProject(projectId, windowId, tabId, titleHint) {
  if (typeof tabId !== 'number') return;
  try {
    const tab = await chrome.tabs.update(tabId, { active: true });
    const winId = tab?.windowId ?? windowId ?? bindings[projectId]?.windowId;
    if (typeof winId === 'number') {
      await raiseAndFocusChromeWindow(winId, titleHint || tab?.title || '');
      scheduleWindowSync(winId, 60);
    }
  } catch {
    // Tab may have closed; open/restore window instead
    if (projectId) {
      await openOrRestoreProjectWindow({ projectId, liveWindowId: windowId });
    }
  }
}

async function closeTabInProject(tabId) {
  if (typeof tabId !== 'number') return;
  await chrome.tabs.remove(tabId).catch(() => {});
}

async function dedupeWindowTabs(projectId, windowId) {
  const targetWinId = typeof windowId === 'number' ? windowId : bindings[projectId]?.windowId;
  if (typeof targetWinId !== 'number') return 0;

  const win = await safeGetWindow(targetWinId, true);
  if (!win || !Array.isArray(win.tabs)) return 0;

  const seen = new Set();
  const toClose = [];
  for (const t of win.tabs) {
    const u = normalizeUrl(t.pendingUrl || t.url || '').toLowerCase();
    if (!u || isBlankNewTabUrl(u)) continue;
    if (seen.has(u)) {
      if (typeof t.id === 'number' && !t.pinned) {
        toClose.push(t.id);
      }
    } else {
      seen.add(u);
    }
  }

  if (toClose.length > 0) {
    await chrome.tabs.remove(toClose).catch(() => {});
    scheduleWindowSync(targetWinId, 80);
    sendNative({
      type: 'ext.toast',
      message: `Closed ${toClose.length} duplicate tab${toClose.length === 1 ? '' : 's'}`,
    });
  } else {
    sendNative({ type: 'ext.toast', message: 'No duplicate tabs found in window' });
  }
  return toClose.length;
}

// --- Chrome Event Listeners ---

chrome.tabs.onCreated.addListener((tab) => {
  if (!tab.incognito && typeof tab.windowId === 'number') {
    scheduleWindowSync(tab.windowId);
  }
});

chrome.tabs.onUpdated.addListener((_tabId, changeInfo, tab) => {
  if (tab.incognito || typeof tab.windowId !== 'number') return;
  if (
    changeInfo.url ||
    changeInfo.title ||
    changeInfo.pinned !== undefined ||
    changeInfo.groupId !== undefined ||
    changeInfo.favIconUrl ||
    changeInfo.status === 'complete'
  ) {
    scheduleWindowSync(tab.windowId);
  }
});

chrome.tabs.onMoved.addListener((_tabId, moveInfo) => {
  scheduleWindowSync(moveInfo.windowId);
});

chrome.tabs.onAttached.addListener((_tabId, attachInfo) => {
  scheduleWindowSync(attachInfo.newWindowId);
});

chrome.tabs.onDetached.addListener((_tabId, detachInfo) => {
  scheduleWindowSync(detachInfo.oldWindowId);
});

chrome.tabs.onActivated.addListener((activeInfo) => {
  scheduleWindowSync(activeInfo.windowId, 120);
});

chrome.tabs.onRemoved.addListener((_tabId, removeInfo) => {
  if (removeInfo.isWindowClosing) {
    closingWindows.add(removeInfo.windowId);
    if (syncTimers.has(removeInfo.windowId)) {
      clearTimeout(syncTimers.get(removeInfo.windowId));
      syncTimers.delete(removeInfo.windowId);
    }
    return;
  }

  // Check if remaining tabs > 0 before syncing, so closing the very last tab of a 1-tab window
  // via Ctrl+W never erases the project's lastTabs snapshot right before windows.onRemoved!
  void (async () => {
    const projectId = findProjectIdByWindowId(removeInfo.windowId);
    if (!projectId) return;
    const win = await safeGetWindow(removeInfo.windowId, true);
    if (!win || !Array.isArray(win.tabs) || win.tabs.length === 0) {
      closingWindows.add(removeInfo.windowId);
      return;
    }
    scheduleWindowSync(removeInfo.windowId, 60);
  })();
});

if (chrome.tabGroups) {
  chrome.tabGroups.onCreated.addListener((g) => scheduleWindowSync(g.windowId));
  chrome.tabGroups.onUpdated.addListener((g) => scheduleWindowSync(g.windowId));
  chrome.tabGroups.onMoved.addListener((g) => scheduleWindowSync(g.windowId));
  chrome.tabGroups.onRemoved.addListener((g) => scheduleWindowSync(g.windowId));
}

chrome.windows.onBoundsChanged?.addListener((win) => {
  if (!win.incognito && typeof win.id === 'number') {
    scheduleWindowSync(win.id, 300);
  }
});

chrome.windows.onCreated.addListener(() => {
  void (async () => {
    await ensureStateLoaded();
    const openWindows = await listOpenWindowsSummary();
    sendNative({ type: 'ext.windows', openWindows });
    broadcastPopupState();
  })();
});

chrome.windows.onRemoved.addListener((closedWindowId) => {
  void (async () => {
    await ensureStateLoaded();
    if (syncTimers.has(closedWindowId)) {
      clearTimeout(syncTimers.get(closedWindowId));
      syncTimers.delete(closedWindowId);
    }
    closingWindows.delete(closedWindowId);

    const projectId = findProjectIdByWindowId(closedWindowId);
    if (!projectId) {
      const openWindows = await listOpenWindowsSummary();
      sendNative({ type: 'ext.windows', openWindows });
      broadcastPopupState();
      return;
    }

    const b = bindings[projectId];
    b.windowId = null;
    const preservedTabs = (b.lastTabs || []).map((t) => ({ ...t, tabId: 0 }));
    b.lastTabs = preservedTabs;

    const { sessionId, wasTabSession } = await resolveClosedWindowSession(closedWindowId, preservedTabs);
    b.lastSessionId = sessionId;
    b.lastClosedWasTabSession = wasTabSession;
    await persistLocalState();

    const openWindows = await listOpenWindowsSummary();
    sendNative({
      type: 'ext.windowSnapshot',
      projectId,
      liveWindowId: null,
      isAttached: true,
      lastSessionId: sessionId || '',
      lastClosedWasTabSession: wasTabSession,
      bounds: b.lastBounds,
      tabs: preservedTabs,
      tabGroups: b.lastTabGroups || [],
      preserveTabsIfEmpty: true,
      openWindows,
    });
    broadcastPopupState();
  })();
});

// --- Right-Click Context Menus ("Add Tab / Link to CozyDo") ---

async function rebuildContextMenus() {
  try {
    await chrome.contextMenus.removeAll();
    chrome.contextMenus.create({
      id: 'cozydo-save-active',
      title: 'Save Tab / Link to CozyDo (Active Project)',
      contexts: ['page', 'link'],
    });

    chrome.contextMenus.create({
      id: 'cozydo-clip-selection',
      title: 'Clip Selected Text to CozyDo',
      contexts: ['selection'],
    });

    chrome.contextMenus.create({
      id: 'cozydo-inbox-active',
      title: 'Throw into CozyDo Project Inbox',
      contexts: ['page', 'link', 'selection'],
    });

    if (Array.isArray(workspaceCache.projects) && workspaceCache.projects.length > 0) {
      chrome.contextMenus.create({
        id: 'cozydo-project-parent',
        title: 'Save / Clip to CozyDo Project...',
        contexts: ['page', 'link', 'selection'],
      });

      for (const proj of workspaceCache.projects) {
        chrome.contextMenus.create({
          id: `cozydo-proj:${proj.id}`,
          parentId: 'cozydo-project-parent',
          title: proj.name,
          contexts: ['page', 'link', 'selection'],
        });
      }
    }
  } catch {
    // Ignore duplicate context menu races
  }
}

chrome.contextMenus.onClicked.addListener((info, tab) => {
  void (async () => {
    await ensureStateLoaded();
    const url = info.linkUrl || info.pageUrl || tab?.url || '';
    const selectedText = typeof info.selectionText === 'string' ? info.selectionText.trim() : '';
    const title = tab?.title || info.linkUrl || url;
    if (!isHttpUrl(url) && !selectedText) return;

    let projectId = workspaceCache.activeProjectId;
    if (typeof info.menuItemId === 'string' && info.menuItemId.startsWith('cozydo-proj:')) {
      projectId = info.menuItemId.slice('cozydo-proj:'.length);
    }

    if (info.menuItemId === 'cozydo-inbox-active') {
      sendNative({
        type: 'ext.addInbox',
        projectId,
        kind: selectedText ? 'clip' : 'link',
        title: title || 'Web Capture',
        content: selectedText || url,
        url: isHttpUrl(url) ? url : null,
      });
      return;
    }

    if (info.menuItemId === 'cozydo-clip-selection' || selectedText) {
      if (isHttpUrl(url)) {
        sendNative({
          type: 'ext.addLinks',
          projectId,
          clippedText: selectedText,
          links: [{ url, title }],
        });
      } else {
        sendNative({
          type: 'ext.addInbox',
          projectId,
          kind: 'clip',
          title: title || 'Text Clip',
          content: selectedText,
        });
      }
      return;
    }

    sendNative({
      type: 'ext.addLinks',
      projectId,
      links: [{ url, title }],
    });
  })();
});

// --- Popup Messaging ---

function broadcastPopupState() {
  chrome.runtime
    .sendMessage({
      type: 'popup.stateUpdated',
      hostConnected,
      workspace: workspaceCache,
      bindings,
    })
    .catch(() => {
      // Popup is closed; ignore
    });
}

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (!msg || typeof msg !== 'object') return false;

  void (async () => {
    await ensureStateLoaded();
    connectToNativeHost();

    switch (msg.type) {
      case 'popup.getState': {
        sendNative({ type: 'ext.ping' });
        const openWindows = await listOpenWindowsSummary();
        sendResponse({
          hostConnected,
          workspace: workspaceCache,
          bindings,
          openWindows,
        });
        break;
      }

      case 'popup.attachCurrentWindow': {
        const ok = await attachWindowToProject(msg.projectId, msg.windowId, true);
        sendResponse({ ok });
        break;
      }

      case 'popup.detachWindow': {
        await detachProjectWindow(msg.projectId, true);
        sendResponse({ ok: true });
        break;
      }

      case 'popup.setAutoSync': {
        if (bindings[msg.projectId]) {
          bindings[msg.projectId].autoSyncToLinks = Boolean(msg.enabled);
          await persistLocalState();
        }
        sendNative({
          type: 'ext.setAutoSync',
          projectId: msg.projectId,
          enabled: Boolean(msg.enabled),
        });
        sendResponse({ ok: true });
        break;
      }

      case 'popup.saveCurrentTab': {
        const [activeTab] = await chrome.tabs.query({ active: true, windowId: msg.windowId });
        if (activeTab && isHttpUrl(activeTab.url)) {
          sendNative({
            type: 'ext.addLinks',
            projectId: msg.projectId,
            links: [{ url: activeTab.url, title: activeTab.title || activeTab.url }],
          });
          sendResponse({ ok: true, saved: 1 });
        } else {
          sendResponse({ ok: false, error: 'Current tab is not an http/https webpage.' });
        }
        break;
      }

      case 'popup.saveAllWindowTabs': {
        const tabs = await chrome.tabs.query({ windowId: msg.windowId });
        const links = tabs
          .filter((t) => isHttpUrl(t.url))
          .map((t) => ({ url: t.url, title: t.title || t.url }));
        if (links.length > 0) {
          sendNative({
            type: 'ext.addLinks',
            projectId: msg.projectId,
            links,
          });
          sendResponse({ ok: true, saved: links.length });
        } else {
          sendResponse({ ok: false, error: 'No http/https tabs in this window.' });
        }
        break;
      }

      case 'popup.throwToInbox': {
        const [activeTab] = await chrome.tabs.query({ active: true, windowId: msg.windowId });
        if (activeTab && isHttpUrl(activeTab.url)) {
          sendNative({
            type: 'ext.addInbox',
            projectId: msg.projectId,
            kind: 'link',
            title: activeTab.title || activeTab.url,
            content: activeTab.url,
            url: activeTab.url,
          });
          sendResponse({ ok: true });
        } else {
          sendResponse({ ok: false, error: 'Current tab is not an http/https webpage.' });
        }
        break;
      }

      case 'popup.dedupeWindowTabs': {
        const closed = await dedupeWindowTabs(msg.projectId, msg.windowId);
        sendResponse({ ok: true, closed });
        break;
      }

      case 'popup.openOrRestoreProject': {
        await openOrRestoreProjectWindow({ projectId: msg.projectId });
        sendResponse({ ok: true });
        break;
      }

      case 'popup.closeProjectWindow': {
        await closeAttachedWindow(msg.projectId, bindings[msg.projectId]?.windowId);
        sendResponse({ ok: true });
        break;
      }

      default:
        sendResponse({ ok: false });
    }
  })();

  return true; // Asynchronous sendResponse
});

chrome.runtime.onInstalled.addListener(() => {
  void ensureStateLoaded().then(() => {
    void rebuildContextMenus();
    connectToNativeHost();
  });
});

chrome.runtime.onStartup.addListener(() => {
  void ensureStateLoaded().then(() => {
    connectToNativeHost();
  });
});

// Boot immediately when service worker wakes
void ensureStateLoaded().then(() => {
  void rebuildContextMenus();
  connectToNativeHost();
});
