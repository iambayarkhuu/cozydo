let currentWindowId = null;
let latestState = {
  hostConnected: false,
  workspace: { activeProjectId: 'honey-hill', projects: [] },
  bindings: {},
};

const connPill = document.getElementById('conn-pill');
const attachedBanner = document.getElementById('attached-banner');
const projectSelect = document.getElementById('project-select');
const attachBtn = document.getElementById('attach-btn');
const autosyncWrap = document.getElementById('autosync-wrap');
const autosyncCheck = document.getElementById('autosync-check');
const saveTabBtn = document.getElementById('save-tab-btn');
const inboxTabBtn = document.getElementById('inbox-tab-btn');
const saveAllBtn = document.getElementById('save-all-btn');
const dedupeBtn = document.getElementById('dedupe-btn');
const statusNote = document.getElementById('status-note');
const projectsList = document.getElementById('projects-list');

function setStatusNote(text) {
  statusNote.textContent = text || '';
  if (text) {
    setTimeout(() => {
      if (statusNote.textContent === text) statusNote.textContent = '';
    }, 3000);
  }
}

function findAttachedProjectForWindow(windowId) {
  for (const [pid, b] of Object.entries(latestState.bindings || {})) {
    if (b && b.windowId === windowId) {
      return pid;
    }
  }
  return null;
}

function render() {
  if (latestState.hostConnected) {
    connPill.textContent = '● CozyDo Connected';
    connPill.className = 'conn-pill online';
  } else {
    connPill.textContent = '○ CozyDo Not Running';
    connPill.className = 'conn-pill offline';
  }

  const projects =
    Array.isArray(latestState.workspace?.projects) && latestState.workspace.projects.length > 0
      ? latestState.workspace.projects
      : [{ id: 'honey-hill', name: 'Honey Hill', color: '#f4b942' }];

  const attachedProjectId = findAttachedProjectForWindow(currentWindowId);
  const previousSelection = projectSelect.value;

  projectSelect.innerHTML = '';
  for (const p of projects) {
    const opt = document.createElement('option');
    opt.value = p.id;
    opt.textContent = p.name;
    projectSelect.appendChild(opt);
  }

  if (attachedProjectId && projects.some((p) => p.id === attachedProjectId)) {
    projectSelect.value = attachedProjectId;
  } else if (previousSelection && projects.some((p) => p.id === previousSelection)) {
    projectSelect.value = previousSelection;
  } else if (latestState.workspace?.activeProjectId) {
    projectSelect.value = latestState.workspace.activeProjectId;
  }

  if (attachedProjectId) {
    const proj = projects.find((p) => p.id === attachedProjectId);
    attachedBanner.textContent = `Attached to "${proj ? proj.name : attachedProjectId}"`;
    attachedBanner.classList.remove('hidden');

    attachBtn.textContent = 'Detach';
    attachBtn.className = 'btn danger';

    autosyncWrap.classList.remove('hidden');
    autosyncCheck.checked = latestState.bindings[attachedProjectId]?.autoSyncToLinks !== false;
  } else {
    attachedBanner.classList.add('hidden');
    attachBtn.textContent = 'Attach Window';
    attachBtn.className = 'btn primary';
    autosyncWrap.classList.add('hidden');
  }

  projectsList.innerHTML = '';
  for (const p of projects) {
    const b = latestState.bindings?.[p.id];
    const isLive = b && typeof b.windowId === 'number';
    const hasSavedTabs =
      (b && Array.isArray(b.lastTabs) && b.lastTabs.length > 0) ||
      (p.chromeSession && Array.isArray(p.chromeSession.tabs) && p.chromeSession.tabs.length > 0);

    const li = document.createElement('li');
    li.className = 'proj-item';

    const meta = document.createElement('div');
    meta.className = 'proj-meta';
    const dot = document.createElement('span');
    dot.className = 'proj-dot';
    dot.style.backgroundColor = p.color || '#e59f28';
    const nameSpan = document.createElement('span');
    nameSpan.className = 'proj-name';
    nameSpan.textContent = p.name;
    meta.append(dot, nameSpan);

    const actions = document.createElement('div');
    actions.className = 'proj-actions';

    const openBtn = document.createElement('button');
    openBtn.type = 'button';
    openBtn.className = 'mini-btn';
    openBtn.textContent = isLive ? 'Focus' : hasSavedTabs ? 'Reopen ↺' : 'Open';
    openBtn.addEventListener('click', () => {
      chrome.runtime.sendMessage({ type: 'popup.openOrRestoreProject', projectId: p.id });
    });
    actions.appendChild(openBtn);

    if (isLive) {
      const closeBtn = document.createElement('button');
      closeBtn.type = 'button';
      closeBtn.className = 'mini-btn';
      closeBtn.textContent = 'Close';
      closeBtn.addEventListener('click', () => {
        chrome.runtime.sendMessage({ type: 'popup.closeProjectWindow', projectId: p.id });
      });
      actions.appendChild(closeBtn);
    }

    li.append(meta, actions);
    projectsList.appendChild(li);
  }
}

attachBtn.addEventListener('click', () => {
  const attachedPid = findAttachedProjectForWindow(currentWindowId);
  if (attachedPid) {
    chrome.runtime.sendMessage({ type: 'popup.detachWindow', projectId: attachedPid }, () => {
      refreshState();
    });
  } else {
    const targetPid = projectSelect.value;
    chrome.runtime.sendMessage(
      {
        type: 'popup.attachCurrentWindow',
        projectId: targetPid,
        windowId: currentWindowId,
      },
      () => refreshState()
    );
  }
});

autosyncCheck.addEventListener('change', () => {
  const attachedPid = findAttachedProjectForWindow(currentWindowId);
  if (!attachedPid) return;
  chrome.runtime.sendMessage({
    type: 'popup.setAutoSync',
    projectId: attachedPid,
    enabled: autosyncCheck.checked,
  });
});

saveTabBtn.addEventListener('click', () => {
  const targetPid = projectSelect.value;
  chrome.runtime.sendMessage(
    {
      type: 'popup.saveCurrentTab',
      projectId: targetPid,
      windowId: currentWindowId,
    },
    (res) => {
      if (res?.ok) {
        setStatusNote('Saved current tab to CozyDo ✓');
      } else {
        setStatusNote(res?.error || 'Could not save tab.');
      }
    }
  );
});

saveAllBtn.addEventListener('click', () => {
  const targetPid = projectSelect.value;
  chrome.runtime.sendMessage(
    {
      type: 'popup.saveAllWindowTabs',
      projectId: targetPid,
      windowId: currentWindowId,
    },
    (res) => {
      if (res?.ok) {
        setStatusNote(`Saved ${res.saved} tab(s) to CozyDo ✓`);
      } else {
        setStatusNote(res?.error || 'Could not save tabs.');
      }
    }
  );
});

inboxTabBtn?.addEventListener('click', () => {
  const targetPid = projectSelect.value;
  chrome.runtime.sendMessage(
    {
      type: 'popup.throwToInbox',
      projectId: targetPid,
      windowId: currentWindowId,
    },
    (res) => {
      if (res?.ok) {
        setStatusNote('Tossed into Project Inbox ✓');
      } else {
        setStatusNote(res?.error || 'Could not capture tab.');
      }
    }
  );
});

dedupeBtn?.addEventListener('click', () => {
  const targetPid = projectSelect.value;
  chrome.runtime.sendMessage(
    {
      type: 'popup.dedupeWindowTabs',
      projectId: targetPid,
      windowId: currentWindowId,
    },
    (res) => {
      if (res?.ok) {
        setStatusNote(
          res.closed > 0 ? `Closed ${res.closed} duplicate tab(s) ✓` : 'No duplicate tabs!'
        );
      }
    }
  );
});

function refreshState() {
  chrome.runtime.sendMessage({ type: 'popup.getState' }, (res) => {
    if (res) {
      latestState = res;
      render();
    }
  });
}

chrome.runtime.onMessage.addListener((msg) => {
  if (msg?.type === 'popup.stateUpdated') {
    latestState = {
      ...latestState,
      hostConnected: msg.hostConnected,
      workspace: msg.workspace || latestState.workspace,
      bindings: msg.bindings || latestState.bindings,
    };
    render();
  }
});

chrome.windows.getCurrent((win) => {
  currentWindowId = win?.id ?? null;
  refreshState();
});
