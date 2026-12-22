import type { SidebarTab } from '../types';

export interface PageInfo {
  label: string;
  title: string;
  description: string;
  projectScoped: boolean;
}

export const PAGE_INFO: Record<SidebarTab, PageInfo> = {
  home: {
    label: 'Home',
    title: 'Home',
    description: '',
    projectScoped: true,
  },
  tasks: {
    label: 'Tasks',
    title: 'Tasks',
    description:
      'Your to-do list for this project. Switch between List, Board and Milestones at the top.',
    projectScoped: true,
  },
  notes: {
    label: 'Notes',
    title: 'Notes',
    description:
      'Free-form notes for this project. Earlier versions are saved automatically.',
    projectScoped: true,
  },
  inbox: {
    label: 'Inbox',
    title: 'Inbox',
    description:
      'Things you saved quickly to sort later. Turn each one into a task, note or link.',
    projectScoped: true,
  },
  files: {
    label: 'Files & links',
    title: 'Files & links',
    description:
      'Shortcuts to files, folders and web pages for this project. Your original files are never moved or changed.',
    projectScoped: true,
  },
  chrome: {
    label: 'Browser tabs',
    title: 'Chrome tabs',
    description:
      'Link a Chrome window to this project so its tabs are saved and can be reopened later.',
    projectScoped: true,
  },
  memory: {
    label: 'History',
    title: 'History',
    description:
      'A timeline of what you did on this project, plus decisions you wrote down.',
    projectScoped: true,
  },
  workspace: {
    label: 'Project setup',
    title: 'Project setup',
    description:
      'Choose this project\'s folder, apps and status, and which windows open when you click "Open project apps".',
    projectScoped: true,
  },
  projects: {
    label: 'All projects',
    title: 'All projects',
    description: 'Create, rename, switch between or delete projects.',
    projectScoped: false,
  },
  animals: {
    label: 'Pets',
    title: 'Meadow pets',
    description: 'Choose which animals live in your 3D meadow.',
    projectScoped: false,
  },
  search: {
    label: 'Search',
    title: 'Search',
    description:
      'Find anything across all projects: tasks, notes, files and links. Shortcut: Ctrl+K.',
    projectScoped: false,
  },
  settings: {
    label: 'Settings',
    title: 'Settings',
    description:
      'Appearance, quiet hours, weather location, startup and Windows options.',
    projectScoped: false,
  },
};
