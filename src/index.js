// TriagePilot — Rovo action handlers and the issue-panel resolver.
// Handlers take an optional second `deps` argument so tests can inject a fake
// Jira client; the Forge runtime always calls them with (payload) only.
import { makeResolver } from '@forge/resolver';
import {
  defaultClient,
  getIssue,
  searchIssues,
  getAssigneeOpenCount,
  applyTriage as applyTriageApi,
} from './jira.js';
import {
  findDuplicates as rankDuplicates,
  scoreTriage,
  backlogHealth as computeHealth,
  issueText,
  tokenize,
  clampInt,
  parseLabels,
  POSSIBLE_DUPLICATE_THRESHOLD,
} from './triage.js';

const MAX_CANDIDATES = 50;

// Keys are interpolated into JQL, so only accept the canonical key shapes:
// project keys like PROJ / PROJ_2, issue keys like PROJ-123. Anything else
// (spaces, quotes, JQL operators) is rejected before it can reach a query.
const PROJECT_KEY_RE = /^[A-Z][A-Z0-9_]*$/;
const ISSUE_KEY_RE = /^[A-Z][A-Z0-9_]*-\d+$/;

function requireIssueKey(payload) {
  const key = String(payload?.issue_key || '').trim().toUpperCase();
  if (!key) throw new Error('Provide an issue_key, e.g. PROJ-123.');
  if (!ISSUE_KEY_RE.test(key)) {
    throw new Error(`Invalid issue_key "${key}": expected a key like PROJ-123.`);
  }
  return key;
}

function requireProjectKey(payload) {
  const key = String(payload?.project_key || '').trim().toUpperCase();
  if (!key) throw new Error('Provide a project_key, e.g. PROJ.');
  if (!PROJECT_KEY_RE.test(key)) {
    throw new Error(`Invalid project_key "${key}": expected a key like PROJ.`);
  }
  return key;
}

// Most significant tokens of a text, for the JQL text pre-filter.
function topKeywords(text, count = 4) {
  const freq = new Map();
  for (const token of tokenize(text)) freq.set(token, (freq.get(token) || 0) + 1);
  return [...freq.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, count)
    .map(([token]) => token);
}

export async function findDuplicates(payload, deps = {}) {
  const client = deps.client || defaultClient();
  const issueKey = payload?.issue_key ? requireIssueKey(payload) : null;
  const text = String(payload?.text || '').trim();
  const projectKey = String(payload?.project_key || '').trim()
    ? requireProjectKey(payload)
    : null;
  const maxResults = clampInt(payload?.max_results, 5, 1, 10);
  if (!issueKey && !text) {
    throw new Error('Provide an issue_key or free text to find duplicates for.');
  }

  let target;
  if (issueKey) {
    target = await getIssue(client, issueKey);
  } else {
    target = {
      key: 'TEXT',
      summary: text,
      description: null,
      labels: [],
      components: [],
    };
  }

  const derived = target.key.includes('-') ? target.key.split('-')[0] : null;
  const project = projectKey || (derived && PROJECT_KEY_RE.test(derived) ? derived : null);
  const baseClauses = ['statusCategory != Done'];
  if (project) baseClauses.push(`project = ${project}`);
  if (issueKey) baseClauses.push(`key != ${issueKey}`);

  // Try a keyword pre-filter first so large backlogs still surface real
  // matches; fall back to the unfiltered scan if Jira rejects the JQL.
  const keywords = topKeywords(issueText(target));
  let candidates;
  const textClause =
    keywords.length > 0
      ? `(${keywords.map((k) => `text ~ "${k}"`).join(' OR ')})`
      : null;
  try {
    const jql = [...baseClauses, ...(textClause ? [textClause] : [])].join(' AND ');
    candidates = await searchIssues(client, jql, { maxResults: MAX_CANDIDATES });
  } catch (e) {
    console.log(`Keyword-prefiltered JQL failed, retrying unfiltered: ${e.message}`);
    candidates = await searchIssues(client, baseClauses.join(' AND '), {
      maxResults: MAX_CANDIDATES,
    });
  }

  const ranked = rankDuplicates(target, candidates, {
    minScore: POSSIBLE_DUPLICATE_THRESHOLD,
    maxResults,
  });
  return {
    target: target.key,
    targetSummary: target.summary,
    project: project || null,
    searched: candidates.length,
    duplicates: ranked,
  };
}

export async function triageIssue(payload, deps = {}) {
  const client = deps.client || defaultClient();
  const issueKey = requireIssueKey(payload);
  const issue = await getIssue(client, issueKey);
  let assigneeOpenCount = null;
  if (issue.assignee?.accountId) {
    assigneeOpenCount = await getAssigneeOpenCount(client, issue.assignee.accountId);
  }
  const verdict = scoreTriage(issue, { assigneeOpenCount });
  return {
    issue: issue.key,
    summary: issue.summary,
    status: issue.status,
    assignee: issue.assignee?.displayName || null,
    ...verdict,
  };
}

export async function backlogHealth(payload, deps = {}) {
  const client = deps.client || defaultClient();
  const projectKey = requireProjectKey(payload);
  const maxIssues = clampInt(payload?.max_issues, 100, 10, 100);
  const issues = await searchIssues(
    client,
    `project = ${projectKey} AND statusCategory != Done ORDER BY updated DESC`,
    { maxResults: maxIssues },
  );
  const report = computeHealth(issues);
  return { project: projectKey, scanned: issues.length, ...report };
}

export async function applyTriage(payload, deps = {}) {
  const client = deps.client || defaultClient();
  const issueKey = requireIssueKey(payload);
  const priority = String(payload?.priority || '').trim() || null;
  const labels = parseLabels(payload?.labels);
  const comment = String(payload?.comment || '').trim() || null;
  if (!priority && labels.length === 0 && !comment) {
    throw new Error('Nothing to apply: give a priority, labels, or a comment.');
  }
  return applyTriageApi(client, issueKey, { priorityName: priority, labels, comment });
}

// Issue-panel data: same verdict + top duplicates for the open issue.
// Exported separately so tests can inject a fake client.
export async function getPanelTriage(client, rawIssueKey) {
  const issueKey = requireIssueKey({ issue_key: rawIssueKey });
  const issue = await getIssue(client, issueKey);
  let assigneeOpenCount = null;
  if (issue.assignee?.accountId) {
    assigneeOpenCount = await getAssigneeOpenCount(client, issue.assignee.accountId);
  }
  const verdict = scoreTriage(issue, { assigneeOpenCount });
  const duplicates = await findDuplicates({ issue_key: issueKey }, { client });
  return {
    issue: issue.key,
    summary: issue.summary,
    status: issue.status,
    assignee: issue.assignee?.displayName || null,
    verdict,
    duplicates: duplicates.duplicates.slice(0, 3),
  };
}

export const handler = makeResolver({
  getTriage: async ({ context }) => {
    const issueKey = context?.extension?.issue?.key;
    if (!issueKey) throw new Error('Open this panel on a Jira issue.');
    return getPanelTriage(defaultClient(), issueKey);
  },
});
