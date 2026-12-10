// Shared fixtures for TriagePilot tests.
// `raw` issues are shaped like Jira REST responses; `normalized` is what
// src/jira.js normalizeIssue() produces from them.

export function adf(text) {
  return {
    type: 'doc',
    version: 1,
    content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
  };
}

function rawIssue({
  key,
  summary,
  description,
  status = 'To Do',
  priority = 'Medium',
  assignee = null,
  created = '2026-11-20T10:00:00.000Z',
  updated = '2026-12-04T10:00:00.000Z',
  labels = [],
  components = [],
  links = 0,
  comments = 0,
}) {
  return {
    key,
    fields: {
      summary,
      description: description ? adf(description) : null,
      status: { name: status },
      priority: { name: priority },
      assignee,
      created,
      updated,
      labels,
      components: components.map((name) => ({ name })),
      issuelinks: Array.from({ length: links }, (_, i) => ({ id: `${key}-link-${i}` })),
      comment: { total: comments, comments: [] },
    },
  };
}

export const ALICE = { accountId: 'alice-123', displayName: 'Alice Chen' };
export const BOB = { accountId: 'bob-456', displayName: 'Bob Lee' };

export const RAW_ISSUES = {
  'PROJ-101': rawIssue({
    key: 'PROJ-101',
    summary: 'Login page crashes on submit',
    description:
      'When a user clicks submit on the login page, the app crashes with a null pointer exception. Happens on Chrome and Firefox. Regression from last release.',
    status: 'In Progress',
    priority: 'High',
    assignee: ALICE,
    created: '2026-11-25T10:00:00.000Z',
    updated: '2026-12-04T10:00:00.000Z',
    labels: ['bug'],
    components: ['auth'],
    links: 3,
    comments: 12,
  }),
  'PROJ-102': rawIssue({
    key: 'PROJ-102',
    summary: 'App crashes when submitting the login form',
    description:
      'Clicking submit on the login form crashes the application. Null pointer exception in the auth handler.',
    status: 'To Do',
    priority: 'Medium',
    assignee: BOB,
    created: '2026-11-28T10:00:00.000Z',
    updated: '2026-12-03T10:00:00.000Z',
    labels: ['bug'],
    components: ['auth'],
    links: 1,
    comments: 2,
  }),
  'PROJ-103': rawIssue({
    key: 'PROJ-103',
    summary: 'Login form throws an error after clicking submit',
    description: 'After clicking submit on login, users see an error page instead of the dashboard.',
    status: 'To Do',
    priority: 'Low',
    created: '2026-12-01T10:00:00.000Z',
    updated: '2026-12-02T10:00:00.000Z',
    labels: [],
    components: ['auth'],
    links: 0,
    comments: 0,
  }),
  'PROJ-104': rawIssue({
    key: 'PROJ-104',
    summary: 'Add dark mode to the settings page',
    description: 'Users want a dark mode toggle in settings. Follow the design system tokens.',
    status: 'To Do',
    priority: 'Low',
    assignee: BOB,
    created: '2026-11-15T10:00:00.000Z',
    updated: '2026-11-20T10:00:00.000Z',
    labels: ['feature'],
    components: ['ui'],
    links: 0,
    comments: 1,
  }),
  'PROJ-105': rawIssue({
    key: 'PROJ-105',
    summary: 'Update onboarding docs',
    description: null,
    status: 'To Do',
    priority: 'Low',
    assignee: null,
    created: '2026-06-01T10:00:00.000Z',
    updated: '2026-08-01T10:00:00.000Z',
    labels: [],
    components: [],
    links: 0,
    comments: 0,
  }),
  'PROJ-106': rawIssue({
    key: 'PROJ-106',
    summary: 'Payment page is very slow to load',
    description:
      'The checkout payment page takes over 8 seconds to load. Likely a slow database query on the orders table.',
    status: 'To Do',
    priority: 'Medium',
    assignee: ALICE,
    created: '2026-11-30T10:00:00.000Z',
    updated: '2026-12-04T10:00:00.000Z',
    labels: [],
    components: ['payments'],
    links: 0,
    comments: 4,
  }),
};

export const ALL_RAW_ISSUES = Object.values(RAW_ISSUES);

export const PRIORITIES = [
  { id: '1', name: 'Highest' },
  { id: '2', name: 'High' },
  { id: '3', name: 'Medium' },
  { id: '4', name: 'Low' },
  { id: '5', name: 'Lowest' },
];
