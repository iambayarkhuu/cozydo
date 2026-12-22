import type {
  CozyPreferences,
  MeadowProject,
  ProjectHeartbeat,
  ProjectTask,
  RecentFolderFileItem,
  WorkspaceState,
} from '../types';

export interface HeartbeatDisplay {
  state: Exclude<ProjectHeartbeat, 'auto'>;
  label: string;
  tone: 'sage' | 'amber' | 'sky' | 'lavender' | 'mist';
  description: string;
}

export function resolveProjectHeartbeat(project: MeadowProject): HeartbeatDisplay {
  const raw = project.dna?.heartbeat || 'auto';
  let resolved: Exclude<ProjectHeartbeat, 'auto'> = 'moving';

  if (raw !== 'auto') {
    resolved = raw;
  } else {
    const total = project.tasks.length;
    const done = project.tasks.filter((t) => t.done).length;
    const hasWaiting = project.tasks.some(
      (t) => !t.done && (t.status === 'waiting' || Boolean(t.waitingOn))
    );

    if (total > 0 && done === total) {
      resolved = 'completed';
    } else if (hasWaiting) {
      resolved = 'waiting';
    } else if (project.lastWorkedAt) {
      const daysIdle =
        (Date.now() - new Date(project.lastWorkedAt).getTime()) / (1000 * 60 * 60 * 24);
      if (daysIdle >= 10) {
        resolved = 'resting';
      }
    }
  }

  switch (resolved) {
    case 'moving':
      return {
        state: 'moving',
        label: 'Moving forward',
        tone: 'sage',
        description: 'Steady progress — ready whenever you are.',
      };
    case 'attention':
      return {
        state: 'attention',
        label: 'Needs attention',
        tone: 'amber',
        description: 'Flagged for gentle focus today.',
      };
    case 'waiting':
      return {
        state: 'waiting',
        label: 'Waiting on something',
        tone: 'sky',
        description: 'Blocked or waiting on an external dependency.',
      };
    case 'paused':
      return {
        state: 'paused',
        label: 'Paused intentionally',
        tone: 'lavender',
        description: 'Paused on purpose — resting guilt-free.',
      };
    case 'resting':
      return {
        state: 'resting',
        label: 'Resting quietly',
        tone: 'mist',
        description: 'No recent edits — pick back up whenever ready.',
      };
    case 'completed':
      return {
        state: 'completed',
        label: 'Completed',
        tone: 'sage',
        description: 'All planned tasks finished.',
      };
  }
}

export function isTaskBlocked(task: ProjectTask, allTasks: ProjectTask[]): boolean {
  if (!task.dependsOnTaskId) return false;
  const blocker = allTasks.find((t) => t.id === task.dependsOnTaskId);
  return Boolean(blocker && !blocker.done);
}

export function resolveNextAction(project: MeadowProject): ProjectTask | null {
  const openTasks = project.tasks.filter((t) => !t.done && !isTaskBlocked(t, project.tasks));
  if (openTasks.length === 0) return null;

  return (
    openTasks.find((t) => t.isNextAction) ||
    openTasks.find((t) => t.status === 'doing' && t.priority === 'focus') ||
    openTasks.find((t) => t.status === 'doing') ||
    openTasks.find((t) => t.priority === 'focus') ||
    openTasks.find((t) => t.status !== 'waiting') ||
    openTasks[0]
  );
}

export function formatRelativeTime(iso?: string | null): string {
  if (!iso) return 'New workspace';
  const ts = new Date(iso).getTime();
  if (Number.isNaN(ts)) return 'Recently';

  const diffMin = Math.max(0, Math.floor((Date.now() - ts) / 60000));
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays === 1) return 'Yesterday';
  if (diffDays < 30) return `${diffDays}d ago`;
  return new Date(ts).toLocaleDateString();
}

export function formatBytes(bytes?: number | null): string {
  if (!bytes || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function parseMinutesOfDay(hhmm: string): number {
  const [hStr, mStr] = (hhmm || '00:00').split(':');
  const h = Math.max(0, Math.min(23, Number(hStr) || 0));
  const m = Math.max(0, Math.min(59, Number(mStr) || 0));
  return h * 60 + m;
}

function isTimeInRange(nowMinutes: number, startHhmm: string, endHhmm: string): boolean {
  const start = parseMinutesOfDay(startHhmm);
  const end = parseMinutesOfDay(endHhmm);
  if (start === end) return false;
  if (start < end) {
    return nowMinutes >= start && nowMinutes < end;
  }
  // Overnight span (e.g. 20:00 -> 08:30)
  return nowMinutes >= start || nowMinutes < end;
}

export function evaluateCalmNotificationGate(
  prefs: CozyPreferences,
  activeProject?: MeadowProject | null
): { allowPopups: boolean; statusLabel: string } {
  if (prefs.snoozeUntilUtc) {
    const until = new Date(prefs.snoozeUntilUtc).getTime();
    if (!Number.isNaN(until) && until > Date.now()) {
      return {
        allowPopups: false,
        statusLabel: `Snoozed until ${new Date(until).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`,
      };
    }
  }

  const now = new Date();
  const nowMin = now.getHours() * 60 + now.getMinutes();

  if (prefs.quietHoursEnabled && isTimeInRange(nowMin, prefs.quietHoursStart, prefs.quietHoursEnd)) {
    return {
      allowPopups: false,
      statusLabel: `Quiet Hours (${prefs.quietHoursStart}–${prefs.quietHoursEnd})`,
    };
  }

  if (activeProject?.dna?.notificationsMuted) {
    return {
      allowPopups: false,
      statusLabel: `${activeProject.name} notifications muted`,
    };
  }

  if (
    activeProject?.dna?.notifyWindowStart &&
    activeProject?.dna?.notifyWindowEnd &&
    !isTimeInRange(nowMin, activeProject.dna.notifyWindowStart, activeProject.dna.notifyWindowEnd)
  ) {
    return {
      allowPopups: false,
      statusLabel: `Outside ${activeProject.name} hours (${activeProject.dna.notifyWindowStart}–${activeProject.dna.notifyWindowEnd})`,
    };
  }

  return { allowPopups: true, statusLabel: 'Calm schedule active' };
}

export interface ProjectBriefing {
  headline: string;
  lastActiveText: string;
  lastDecision?: string;
  lastCompletedTask?: string;
  recentFileSummary?: string;
  unreadLinksCount: number;
  inboxCount: number;
  suggestedNextActions: string[];
}

export function generateProjectBriefing(
  project: MeadowProject,
  recentFiles: RecentFolderFileItem[]
): ProjectBriefing {
  const lastActiveText = formatRelativeTime(project.lastWorkedAt);
  const completedTasks = project.tasks.filter((t) => t.done);
  const openTasks = project.tasks.filter((t) => !t.done);
  const lastCompleted =
    project.memory.find((m) => m.kind === 'task')?.summary ||
    (completedTasks.length > 0 ? completedTasks[completedTasks.length - 1].text : undefined);
  const lastDecision = project.memory.find((m) => m.kind === 'decision')?.summary;

  const rootRecent = recentFiles.filter((f) => f.source === 'root');
  const recentFileSummary =
    rootRecent.length > 0
      ? `Recently edited ${rootRecent
          .slice(0, 2)
          .map((f) => f.name)
          .join(', ')}${rootRecent.length > 2 ? ` (+${rootRecent.length - 2} more)` : ''}`
      : project.fileRefs.length > 0
      ? `${project.fileRefs.length} linked file/folder reference${project.fileRefs.length === 1 ? '' : 's'}`
      : undefined;

  const unreadLinksCount = project.links.filter((l) => l.readingStatus !== 'reviewed').length;
  const inboxCount = project.inbox.length;

  const suggestions: string[] = [];
  const nextAct = resolveNextAction(project);
  if (nextAct) {
    suggestions.push(`Continue Next Action: "${nextAct.text}"`);
  }
  if (inboxCount > 0) {
    suggestions.push(`Triage ${inboxCount} unsorted capture${inboxCount === 1 ? '' : 's'} in Project Inbox`);
  }
  if (unreadLinksCount > 0) {
    const topLink = project.links.find((l) => l.readingStatus !== 'reviewed');
    if (topLink) {
      suggestions.push(`Review saved reference: "${topLink.title}"`);
    }
  }
  if (rootRecent.length > 0) {
    suggestions.push(`Pick up where you edited ${rootRecent[0].relativePath}`);
  }
  if (suggestions.length === 0) {
    suggestions.push(`Define the next milestone or quick task for ${project.name}`);
  }

  const headline = `${completedTasks.length} done · ${openTasks.length} open${
    project.dna.goal ? ` · Goal: ${project.dna.goal}` : ''
  }`;

  return {
    headline,
    lastActiveText,
    lastDecision,
    lastCompletedTask: lastCompleted,
    recentFileSummary,
    unreadLinksCount,
    inboxCount,
    suggestedNextActions: suggestions.slice(0, 4),
  };
}

export interface UniversalSearchHit {
  projectId: string;
  projectName: string;
  projectColor: string;
  kind:
    | 'Next Action'
    | 'Task'
    | 'Note'
    | 'File'
    | 'Recent File'
    | 'Cloud Doc'
    | 'Web Clip'
    | 'Link'
    | 'Chrome Tab'
    | 'Inbox'
    | 'Decision'
    | 'Milestone';
  label: string;
  sublabel: string;
  tags: string[];
  timestamp?: string | null;
  target?: string;
  chromeTabId?: number;
  previewFilePath?: string;
}

export function runUniversalProjectSearch(
  rawQuery: string,
  workspace: WorkspaceState,
  recentFiles: RecentFolderFileItem[]
): UniversalSearchHit[] {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return [];

  // Parse natural-language time & kind hints ("last week", "today", "#tag", "unread", "decisions", "files")
  let minTimestampMs: number | null = null;
  let kindFilter: string | null = null;
  let unreadOnly = false;
  const requiredTags: string[] = [];

  let cleaned = q;
  if (cleaned.includes('last week') || cleaned.includes('past week')) {
    minTimestampMs = Date.now() - 8 * 24 * 60 * 60 * 1000;
    cleaned = cleaned.replace(/\b(last|past)\s+week\b/g, '');
  } else if (cleaned.includes('yesterday')) {
    minTimestampMs = Date.now() - 2 * 24 * 60 * 60 * 1000;
    cleaned = cleaned.replace(/\byesterday\b/g, '');
  } else if (cleaned.includes('today')) {
    minTimestampMs = Date.now() - 24 * 60 * 60 * 1000;
    cleaned = cleaned.replace(/\btoday\b/g, '');
  }

  if (/\bunread\b/.test(cleaned)) {
    unreadOnly = true;
    cleaned = cleaned.replace(/\bunread\b/g, '');
  }

  const tagMatches = cleaned.match(/#[a-z0-9_-]+/g) || [];
  for (const tm of tagMatches) {
    requiredTags.push(tm.slice(1));
    cleaned = cleaned.replace(tm, '');
  }

  const typeMatch = cleaned.match(/\btype:(file|task|web|note|decision|inbox|tab)\b/);
  if (typeMatch) {
    kindFilter = typeMatch[1];
    cleaned = cleaned.replace(typeMatch[0], '');
  }

  // Strip natural-language filler words so "find the terrain shader reference I saved" matches "terrain shader"
  const stopWords = new Set(['find', 'the', 'what', 'where', 'did', 'i', 'save', 'saved', 'in', 'on', 'my', 'for', 'from']);
  const tokens = cleaned
    .split(/\s+/)
    .map((w) => w.replace(/[^a-z0-9._/-]/g, ''))
    .filter((w) => w.length > 0 && !stopWords.has(w));

  const matchesQuery = (haystack: string, itemTags: string[] = [], ts?: string | null): boolean => {
    if (minTimestampMs !== null && ts) {
      const parsedTs = new Date(ts).getTime();
      if (!Number.isNaN(parsedTs) && parsedTs < minTimestampMs) return false;
    }
    for (const reqTag of requiredTags) {
      if (!itemTags.some((t) => t.toLowerCase().includes(reqTag))) return false;
    }
    if (tokens.length === 0) return true;
    const lowerHay = `${haystack} ${itemTags.join(' ')}`.toLowerCase();
    return tokens.every((tok) => lowerHay.includes(tok));
  };

  const projects = workspace.preferences.focusPresenceMode
    ? workspace.projects.filter((p) => p.id === workspace.activeProjectId)
    : workspace.projects;

  const hits: UniversalSearchHit[] = [];

  for (const p of projects) {
    if (!unreadOnly && (!kindFilter || kindFilter === 'task')) {
      for (const t of p.tasks) {
        const subText = (t.subtasks || []).map((s) => s.text).join(' ');
        if (matchesQuery(`${t.text} ${subText} ${t.waitingOn || ''}`, t.tags, t.completedAt || p.lastWorkedAt)) {
          hits.push({
            projectId: p.id,
            projectName: p.name,
            projectColor: p.color,
            kind: t.isNextAction && !t.done ? 'Next Action' : 'Task',
            label: t.text,
            sublabel: `${p.name} · ${t.done ? 'Completed' : t.status || 'To Do'}${t.waitingOn ? ` (Waiting on ${t.waitingOn})` : ''}`,
            tags: t.tags || [],
          });
        }
      }
      for (const ms of p.milestones || []) {
        if (matchesQuery(ms.title, [], ms.targetDate)) {
          hits.push({
            projectId: p.id,
            projectName: p.name,
            projectColor: p.color,
            kind: 'Milestone',
            label: ms.title,
            sublabel: `${p.name} · Milestone${ms.targetDate ? ` (${ms.targetDate})` : ''}`,
            tags: [],
          });
        }
      }
    }

    if (!unreadOnly && (!kindFilter || kindFilter === 'file')) {
      for (const f of p.fileRefs) {
        if (matchesQuery(`${f.name} ${f.path} ${f.annotation || ''} ${f.collection || ''} ${f.provider || ''}`, f.tags, f.lastModifiedUtc || f.addedAt)) {
          hits.push({
            projectId: p.id,
            projectName: p.name,
            projectColor: p.color,
            kind: 'File',
            label: f.name,
            sublabel: `${p.name} · ${f.provider !== 'local' ? `[${f.provider}] ` : ''}${f.path}`,
            tags: f.tags || [],
            target: f.path,
            previewFilePath: f.path,
          });
        }
      }
      if (p.id === workspace.activeProjectId) {
        for (const rf of recentFiles) {
          if (matchesQuery(`${rf.name} ${rf.relativePath}`, [], rf.lastModifiedUtc)) {
            hits.push({
              projectId: p.id,
              projectName: p.name,
              projectColor: p.color,
              kind: 'Recent File',
              label: rf.name,
              sublabel: `${p.name} (${rf.source}) · ${rf.relativePath}`,
              tags: [],
              target: rf.path,
              previewFilePath: rf.path,
            });
          }
        }
      }
    }

    if (!kindFilter || kindFilter === 'web') {
      for (const l of p.links) {
        if (unreadOnly && l.readingStatus === 'reviewed') continue;
        if (matchesQuery(`${l.title} ${l.url} ${l.annotation || ''} ${l.clippedText || ''}`, l.tags, l.addedAt)) {
          hits.push({
            projectId: p.id,
            projectName: p.name,
            projectColor: p.color,
            kind: l.kind === 'cloud-doc' ? 'Cloud Doc' : l.kind === 'clip' ? 'Web Clip' : 'Link',
            label: l.title,
            sublabel: `${p.name} · ${l.readingStatus || 'unread'} · ${l.clippedText ? `"${l.clippedText.slice(0, 60)}..."` : l.url}`,
            tags: l.tags || [],
            target: l.url,
          });
        }
      }
    }

    if (!unreadOnly && (!kindFilter || kindFilter === 'tab' || kindFilter === 'web')) {
      for (const ct of p.chromeSession?.tabs ?? []) {
        if (matchesQuery(`${ct.title} ${ct.url}`, [], p.chromeSession?.updatedAt)) {
          hits.push({
            projectId: p.id,
            projectName: p.name,
            projectColor: p.color,
            kind: 'Chrome Tab',
            label: ct.title,
            sublabel: `${p.name} · ${typeof p.chromeSession?.liveWindowId === 'number' ? 'Live Tab' : 'Saved Window Tab'} · ${ct.url}`,
            tags: [],
            target: ct.url,
            chromeTabId: typeof p.chromeSession?.liveWindowId === 'number' ? ct.tabId : undefined,
          });
        }
      }
    }

    if (!unreadOnly && (!kindFilter || kindFilter === 'note')) {
      for (const line of p.notes.split(/\r?\n/)) {
        const trimmed = line.trim();
        if (trimmed && matchesQuery(trimmed, [], p.lastWorkedAt)) {
          hits.push({
            projectId: p.id,
            projectName: p.name,
            projectColor: p.color,
            kind: 'Note',
            label: trimmed,
            sublabel: `${p.name} · Field Notes`,
            tags: [],
          });
        }
      }
    }

    if (!unreadOnly && (!kindFilter || kindFilter === 'inbox')) {
      for (const inb of p.inbox || []) {
        if (matchesQuery(`${inb.title} ${inb.content} ${inb.url || ''}`, [], inb.createdAt)) {
          hits.push({
            projectId: p.id,
            projectName: p.name,
            projectColor: p.color,
            kind: 'Inbox',
            label: inb.title,
            sublabel: `${p.name} Inbox · ${inb.content.slice(0, 70)}`,
            tags: [],
            target: inb.url || inb.filePath || undefined,
          });
        }
      }
    }

    if (!unreadOnly && (!kindFilter || kindFilter === 'decision')) {
      for (const mem of p.memory || []) {
        if (matchesQuery(`${mem.summary} ${mem.detail || ''}`, [], mem.timestamp)) {
          hits.push({
            projectId: p.id,
            projectName: p.name,
            projectColor: p.color,
            kind: 'Decision',
            label: mem.summary,
            sublabel: `${p.name} · ${mem.kind.toUpperCase()} · ${formatRelativeTime(mem.timestamp)}`,
            tags: [],
          });
        }
      }
    }
  }

  return hits.slice(0, 45);
}
