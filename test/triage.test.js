import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  tokenize,
  adfToText,
  issueText,
  findDuplicates,
  scoreTriage,
  backlogHealth,
  clampInt,
  parseLabels,
} from '../src/triage.js';
import { normalizeIssue } from '../src/jira.js';
import { RAW_ISSUES, ALL_RAW_ISSUES, adf } from '../test-support/fixtures.js';

const NOW = new Date('2026-12-05T12:00:00.000Z');
const normalized = Object.fromEntries(
  ALL_RAW_ISSUES.map((raw) => [raw.key, normalizeIssue(raw)]),
);

describe('tokenize', () => {
  it('lowercases, drops stopwords and short tokens, stems plurals', () => {
    const tokens = tokenize('The login pages are crashing on submit');
    assert.ok(tokens.includes('login'));
    assert.ok(tokens.includes('crash')); // crashing -> crash
    assert.ok(tokens.includes('page')); // pages -> page
    assert.ok(!tokens.includes('the'));
    assert.ok(!tokens.includes('on'));
  });
});

describe('adfToText', () => {
  it('flattens nested ADF docs and tolerates nulls and strings', () => {
    assert.equal(adfToText(adf('hello world')), 'hello world');
    assert.equal(adfToText(null), '');
    assert.equal(adfToText('plain'), 'plain');
    assert.equal(
      adfToText({ type: 'doc', version: 1, content: [adf('a'), adf('b')] }),
      'a b',
    );
  });
});

describe('findDuplicates', () => {
  it('ranks near-duplicates of the login crash first, unrelated last', () => {
    const ranked = findDuplicates(normalized['PROJ-101'], [
      normalized['PROJ-102'],
      normalized['PROJ-103'],
      normalized['PROJ-104'],
      normalized['PROJ-106'],
    ]);
    assert.ok(ranked.length >= 2, 'expected at least the two login issues');
    assert.equal(ranked[0].key, 'PROJ-102');
    assert.ok(ranked[0].score >= 0.5, `top score ${ranked[0].score} should be >= 0.5`);
    assert.ok(ranked[0].sharedTerms.includes('login'));
    assert.ok(!ranked.some((r) => r.key === 'PROJ-104'), 'dark mode must not match');
    assert.ok(!ranked.some((r) => r.key === 'PROJ-106'), 'payments must not match');
  });

  it('returns nothing when there is no real match', () => {
    const ranked = findDuplicates(normalized['PROJ-104'], [normalized['PROJ-106']]);
    assert.equal(ranked.length, 0);
  });

  it('respects maxResults and minScore', () => {
    const ranked = findDuplicates(
      normalized['PROJ-101'],
      [normalized['PROJ-102'], normalized['PROJ-103']],
      { maxResults: 1 },
    );
    assert.equal(ranked.length, 1);
  });
});

describe('scoreTriage', () => {
  it('raises priority for a crashing, heavily discussed issue', () => {
    const verdict = scoreTriage(normalized['PROJ-101'], { assigneeOpenCount: 4 }, NOW);
    assert.equal(verdict.recommendedPriority, 'Highest');
    assert.ok(verdict.reasons.some((r) => r.includes('crash')));
    assert.ok(verdict.reasons.some((r) => r.includes('12 comments')));
    assert.ok(verdict.suggestedLabels.includes('bug'));
    assert.ok(verdict.confidence >= 0.7);
  });

  it('flags missing info and lowers confidence for an undescribed issue', () => {
    const verdict = scoreTriage(normalized['PROJ-105'], {}, NOW);
    assert.ok(verdict.missingInfo.includes('description'));
    assert.ok(verdict.missingInfo.includes('assignee'));
    assert.ok(verdict.riskFlags.includes('unassigned'));
    assert.ok(verdict.riskFlags.includes('stale'));
    assert.ok(verdict.confidence < 0.85);
    assert.ok(verdict.suggestedLabels.includes('needs-info'));
  });

  it('flags an overloaded assignee', () => {
    const verdict = scoreTriage(normalized['PROJ-106'], { assigneeOpenCount: 22 }, NOW);
    assert.ok(verdict.riskFlags.includes('assignee-overloaded'));
    assert.ok(verdict.suggestedLabels.includes('performance'));
  });

  it('keeps a calm feature request at its current priority', () => {
    const verdict = scoreTriage(normalized['PROJ-104'], { assigneeOpenCount: 2 }, NOW);
    assert.equal(verdict.recommendedPriority, 'Low');
    assert.ok(verdict.confidence >= 0.7);
  });
});

describe('backlogHealth', () => {
  it('counts unassigned, stale and undescribed issues and clusters duplicates', () => {
    const report = backlogHealth(Object.values(normalized), NOW);
    assert.equal(report.total, 6);
    assert.equal(report.unassigned, 2); // PROJ-103, PROJ-105
    assert.equal(report.noDescription, 1); // PROJ-105
    assert.equal(report.staleCount, 1); // PROJ-105 (updated Aug 1)
    assert.equal(report.staleIssues[0].key, 'PROJ-105');
    assert.ok(
      report.duplicateClusters.some((c) => c.members.includes('PROJ-101') && c.members.includes('PROJ-102')),
      'login crash cluster expected',
    );
    assert.ok(report.topAssignees.some((a) => a.name === 'Alice Chen' && a.openIssues === 2));
  });
});

describe('helpers', () => {
  it('clampInt falls back and clamps', () => {
    assert.equal(clampInt(undefined, 5, 1, 10), 5);
    assert.equal(clampInt(99, 5, 1, 10), 10);
    assert.equal(clampInt(0, 5, 1, 10), 1);
    assert.equal(clampInt('7', 5, 1, 10), 7);
  });

  it('parseLabels splits, lowercases and cleans', () => {
    assert.deepEqual(parseLabels('Bug, needs-info , performance!'), [
      'bug',
      'needs-info',
      'performance',
    ]);
    assert.deepEqual(parseLabels(''), []);
  });

  it('issueText joins summary, description, labels and components', () => {
    const text = issueText(normalized['PROJ-101']);
    assert.ok(text.includes('Login page crashes on submit'));
    assert.ok(text.includes('null pointer'));
    assert.ok(text.includes('auth'));
  });
});
