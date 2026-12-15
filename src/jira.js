// Jira API layer for TriagePilot.
// All functions take an explicit client so tests can inject a fake.
// In production the client is api.asUser() — actions run as the person chatting.
import api, { route } from '@forge/api';
import { adfToText } from './triage.js';

export const DEFAULT_FIELDS =
  'summary,description,status,priority,assignee,created,updated,labels,components,issuelinks,comment';

export function defaultClient() {
  return api.asUser();
}

function checkResponse(res, what) {
  if (!res.ok) {
    throw new Error(`Jira request failed (${what}): HTTP ${res.status}`);
  }
  return res.json();
}

// Flatten a Jira REST issue into the shape src/triage.js works with.
export function normalizeIssue(raw) {
  const fields = raw.fields || {};
  return {
    key: raw.key,
    summary: fields.summary || '',
    description: fields.description || null,
    descriptionText: adfToText(fields.description),
    status: fields.status?.name || 'Unknown',
    priority: fields.priority?.name || 'Medium',
    assignee: fields.assignee
      ? { accountId: fields.assignee.accountId, displayName: fields.assignee.displayName }
      : null,
    created: fields.created || null,
    updated: fields.updated || null,
    labels: fields.labels || [],
    components: (fields.components || []).map((c) => c.name),
    linkCount: (fields.issuelinks || []).length,
    commentCount: fields.comment?.total ?? (fields.comment?.comments || []).length,
  };
}

export async function getIssue(client, issueKey) {
  const res = await client.requestJira(
    route`/rest/api/3/issue/${issueKey}?fields=${DEFAULT_FIELDS}`,
  );
  const raw = await checkResponse(res, `get issue ${issueKey}`);
  return normalizeIssue(raw);
}

// JQL search (GET /rest/api/3/search/jql). Returns normalized issues.
export async function searchIssues(client, jql, { fields = DEFAULT_FIELDS, maxResults = 50 } = {}) {
  const res = await client.requestJira(
    route`/rest/api/3/search/jql?jql=${jql}&fields=${fields}&maxResults=${maxResults}`,
  );
  const data = await checkResponse(res, 'JQL search');
  return (data.issues || []).map(normalizeIssue);
}

// Count of open issues assigned to an account id (for workload signals).
// The enhanced JQL search (/search/jql) returns no `total` — it paginates
// with nextPageToken — so counts come from the dedicated approximate-count
// endpoint: POST /rest/api/3/search/approximate-count { jql } -> { count }.
export async function getAssigneeOpenCount(client, accountId) {
  const escaped = String(accountId).replace(/["\\]/g, '\\$&');
  const res = await client.requestJira(route`/rest/api/3/search/approximate-count`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      jql: `assignee = "${escaped}" AND statusCategory != Done`,
    }),
  });
  const data = await checkResponse(res, 'assignee workload');
  return data.count ?? 0;
}

export async function getPriorities(client) {
  const res = await client.requestJira(route`/rest/api/3/priority`);
  const data = await checkResponse(res, 'list priorities');
  return data || [];
}

// Apply a triage decision: set priority (by name), add labels, leave a comment.
export async function applyTriage(client, issueKey, { priorityName, labels = [], comment }) {
  const applied = { priority: null, labelsAdded: [], commentAdded: false };
  const fields = {};

  if (priorityName) {
    const priorities = await getPriorities(client);
    const match = priorities.find(
      (p) => p.name.toLowerCase() === String(priorityName).toLowerCase(),
    );
    if (!match) {
      throw new Error(
        `Unknown priority "${priorityName}". Valid priorities: ${priorities.map((p) => p.name).join(', ')}`,
      );
    }
    fields.priority = { id: match.id };
    applied.priority = match.name;
  }
  if (labels.length > 0) {
    const current = await getIssue(client, issueKey);
    const merged = [...new Set([...(current.labels || []), ...labels])];
    fields.labels = merged;
    applied.labelsAdded = [...new Set(labels)].filter(
      (l) => !(current.labels || []).includes(l),
    );
  }
  if (Object.keys(fields).length > 0) {
    const res = await client.requestJira(route`/rest/api/3/issue/${issueKey}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fields }),
    });
    if (res.status !== 204 && !res.ok) {
      throw new Error(`Updating issue ${issueKey} failed: HTTP ${res.status}`);
    }
  }
  if (comment) {
    const res = await client.requestJira(route`/rest/api/3/issue/${issueKey}/comment`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        body: {
          type: 'doc',
          version: 1,
          content: [{ type: 'paragraph', content: [{ type: 'text', text: comment }] }],
        },
      }),
    });
    if (!res.ok) {
      throw new Error(`Adding a comment to ${issueKey} failed: HTTP ${res.status}`);
    }
    applied.commentAdded = true;
  }
  return { key: issueKey, ...applied };
}
