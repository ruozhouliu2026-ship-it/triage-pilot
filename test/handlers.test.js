import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { findDuplicates, triageIssue, backlogHealth, applyTriage, getPanelTriage, handler } from '../src/index.js';
import { getAssigneeOpenCount } from '../src/jira.js';
import { RAW_ISSUES, ALL_RAW_ISSUES, PRIORITIES } from '../test-support/fixtures.js';

// Minimal fake for api.asUser(): answers requestJira calls from fixture data
// and records mutations so applyTriage can be verified.
function makeFakeClient() {
  const calls = [];
  const client = {
    calls,
    async requestJira(url, options = {}) {
      // @forge/api `route` returns { value_: '...' }, not a plain string.
      const u = typeof url === 'string' ? url : (url?.value_ ?? url?.path ?? String(url));
      const method = options.method || 'GET';
      calls.push({ url: u, method, body: options.body });
      const ok = (status, body) => ({
        ok: status >= 200 && status < 300,
        status,
        json: async () => body,
      });

      if (u.includes('/rest/api/3/priority')) {
        return ok(200, PRIORITIES);
      }
      if (u.includes('/rest/api/3/search/approximate-count')) {
        // Real shape: POST { jql } -> { count }. No `total` anywhere.
        const { jql } = JSON.parse(options.body || '{}');
        if (!/assignee = "/.test(jql || '')) return ok(400, { errorMessages: ['bad jql'] });
        return ok(200, { count: 22 });
      }
      if (u.includes('/rest/api/3/search/jql')) {
        const exclude = /key%20!%3D%20([A-Z]+-\d+)/.exec(u);
        const excludedKey = exclude ? decodeURIComponent(exclude[1]) : null;
        const issues = ALL_RAW_ISSUES.filter((i) => i.key !== excludedKey);
        // Enhanced search shape: issues + isLast/nextPageToken, never `total`.
        return ok(200, { issues, isLast: true });
      }
      const commentMatch = /\/rest\/api\/3\/issue\/([A-Z]+-\d+)\/comment/.exec(u);
      if (commentMatch && method === 'POST') {
        return ok(201, { id: '10001' });
      }
      const issueMatch = /\/rest\/api\/3\/issue\/([A-Z]+-\d+)/.exec(u);
      if (issueMatch && method === 'PUT') {
        return { ok: true, status: 204, json: async () => ({}) };
      }
      if (issueMatch) {
        const issue = RAW_ISSUES[issueMatch[1]];
        if (!issue) return ok(404, { errorMessages: ['Issue does not exist'] });
        return ok(200, issue);
      }
      return ok(404, { errorMessages: ['not found'] });
    },
  };
  return client;
}

describe('findDuplicates handler', () => {
  it('finds the login-crash duplicates for PROJ-101', async () => {
    const client = makeFakeClient();
    const result = await findDuplicates({ issue_key: 'PROJ-101' }, { client });
    assert.equal(result.target, 'PROJ-101');
    assert.ok(result.duplicates.length >= 1);
    assert.equal(result.duplicates[0].key, 'PROJ-102');
    assert.ok(result.duplicates[0].score >= 0.5);
  });

  it('works from free text without an issue key', async () => {
    const client = makeFakeClient();
    const result = await findDuplicates(
      { text: 'login form crashes after submit', project_key: 'PROJ' },
      { client },
    );
    assert.ok(result.duplicates.some((d) => d.key === 'PROJ-101'));
  });

  it('throws when neither issue_key nor text is given', async () => {
    const client = makeFakeClient();
    await assert.rejects(() => findDuplicates({}, { client }), /issue_key or free text/);
  });
});

describe('triageIssue handler', () => {
  it('returns a verdict with workload context', async () => {
    const client = makeFakeClient();
    const verdict = await triageIssue({ issue_key: 'PROJ-101' }, { client });
    assert.equal(verdict.issue, 'PROJ-101');
    assert.equal(verdict.recommendedPriority, 'Highest');
    assert.equal(verdict.signals.assigneeOpenCount, 22);
    assert.ok(verdict.signals.commentCount === 12);
  });

  it('throws for a missing issue', async () => {
    const client = makeFakeClient();
    await assert.rejects(() => triageIssue({ issue_key: 'PROJ-999' }, { client }), /HTTP 404/);
  });
});

describe('backlogHealth handler', () => {
  it('scans the project and reports the fixture backlog', async () => {
    const client = makeFakeClient();
    const report = await backlogHealth({ project_key: 'PROJ' }, { client });
    assert.equal(report.project, 'PROJ');
    assert.equal(report.total, 6);
    assert.equal(report.unassigned, 2);
    assert.equal(report.staleCount, 1);
    assert.ok(report.duplicateClusters.length >= 1);
  });
});

describe('applyTriage handler', () => {
  it('sets priority, adds labels and leaves a comment', async () => {
    const client = makeFakeClient();
    const result = await applyTriage(
      {
        issue_key: 'PROJ-103',
        priority: 'High',
        labels: 'bug, needs-info',
        comment: 'TriagePilot: raised to High — likely duplicate of PROJ-101.',
      },
      { client },
    );
    assert.equal(result.key, 'PROJ-103');
    assert.equal(result.priority, 'High');
    assert.deepEqual(result.labelsAdded, ['bug', 'needs-info']);
    assert.equal(result.commentAdded, true);
    assert.ok(client.calls.some((c) => c.method === 'PUT'));
    assert.ok(client.calls.some((c) => c.method === 'POST'));
  });

  it('rejects an unknown priority name', async () => {
    const client = makeFakeClient();
    await assert.rejects(
      () => applyTriage({ issue_key: 'PROJ-103', priority: 'Urgent' }, { client }),
      /Unknown priority/,
    );
  });

  it('throws when there is nothing to apply', async () => {
    const client = makeFakeClient();
    await assert.rejects(() => applyTriage({ issue_key: 'PROJ-103' }, { client }), /Nothing to apply/);
  });
});

describe('issue-panel data (getPanelTriage)', () => {
  it('returns verdict + top duplicates for the open issue', async () => {
    const client = makeFakeClient();
    const panel = await getPanelTriage(client, 'PROJ-101');
    assert.equal(panel.issue, 'PROJ-101');
    assert.equal(panel.verdict.recommendedPriority, 'Highest');
    assert.ok(panel.duplicates.length >= 1);
    assert.equal(panel.duplicates[0].key, 'PROJ-102');
  });

  it('exports a resolver handler function', () => {
    assert.equal(typeof handler, 'function');
  });
});

describe('assignee open count (approximate-count regression)', () => {
  it('reads { count } from POST /search/approximate-count, not search total', async () => {
    const client = makeFakeClient();
    const count = await getAssigneeOpenCount(client, 'alice-123');
    assert.equal(count, 22);
    const call = client.calls.find((c) => c.url.includes('/search/approximate-count'));
    assert.ok(call, 'expected an approximate-count call');
    assert.equal(call.method, 'POST');
    assert.match(JSON.parse(call.body).jql, /assignee = "alice-123" AND statusCategory != Done/);
    // The old broken path (maxResults=0 search reading data.total) is gone.
    assert.ok(!client.calls.some((c) => c.url.includes('maxResults=0')));
  });
});

describe('key validation (JQL injection guard)', () => {
  it('rejects a project_key containing JQL before any request', async () => {
    const client = makeFakeClient();
    await assert.rejects(
      () => backlogHealth({ project_key: 'PROJ OR project = SECRET' }, { client }),
      /Invalid project_key/,
    );
    assert.equal(client.calls.length, 0);
  });

  it('rejects a quoted project_key in findDuplicates', async () => {
    const client = makeFakeClient();
    await assert.rejects(
      () => findDuplicates({ text: 'login crash', project_key: 'PROJ" OR "1"="1' }, { client }),
      /Invalid project_key/,
    );
    assert.equal(client.calls.length, 0);
  });

  it('rejects an issue_key containing JQL operators', async () => {
    const client = makeFakeClient();
    await assert.rejects(
      () => triageIssue({ issue_key: 'PROJ-101 OR statusCategory = Done' }, { client }),
      /Invalid issue_key/,
    );
    assert.equal(client.calls.length, 0);
  });

  it('rejects a project-only key where an issue_key is required', async () => {
    const client = makeFakeClient();
    await assert.rejects(
      () => applyTriage({ issue_key: 'PROJ', labels: 'bug' }, { client }),
      /Invalid issue_key/,
    );
    assert.equal(client.calls.length, 0);
  });

  it('still accepts lowercase keys by normalizing them', async () => {
    const client = makeFakeClient();
    const verdict = await triageIssue({ issue_key: 'proj-101' }, { client });
    assert.equal(verdict.issue, 'PROJ-101');
    const report = await backlogHealth({ project_key: 'proj' }, { client });
    assert.equal(report.project, 'PROJ');
  });
});

describe('applyTriage labelsAdded reporting', () => {
  it('reports only labels that were actually new', async () => {
    const client = makeFakeClient();
    // PROJ-101 already carries the `bug` label in the fixtures.
    const result = await applyTriage(
      { issue_key: 'PROJ-101', labels: 'bug, needs-info' },
      { client },
    );
    assert.deepEqual(result.labelsAdded, ['needs-info']);
  });
});
