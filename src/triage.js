// TriagePilot — pure, deterministic triage logic.
// No network access, no LLM calls. Everything here is unit-tested in test/.

export const STALE_DAYS = 90;
export const DUPLICATE_THRESHOLD = 0.5;
export const POSSIBLE_DUPLICATE_THRESHOLD = 0.35;
export const PRIORITY_ORDER = ['Highest', 'High', 'Medium', 'Low', 'Lowest'];

// Small English stopword list for similarity matching.
export const STOPWORDS = new Set([
  'a', 'an', 'the', 'and', 'or', 'but', 'if', 'then', 'else', 'when', 'while',
  'of', 'at', 'by', 'for', 'with', 'about', 'into', 'through', 'after', 'over',
  'between', 'out', 'against', 'during', 'without', 'before', 'under', 'around',
  'among', 'is', 'are', 'was', 'were', 'be', 'been', 'being', 'have', 'has',
  'had', 'having', 'do', 'does', 'did', 'doing', 'would', 'should', 'could',
  'ought', 'i', 'you', 'he', 'she', 'it', 'we', 'they', 'them', 'their', 'this',
  'that', 'these', 'those', 'am', 'as', 'to', 'in', 'on', 'from', 'up', 'down',
  'not', 'no', 'nor', 'so', 'than', 'too', 'very', 'can', 'will', 'just', 'also',
  'please', 'should', 'via', 'per', 'etc', 'eg', 'ie',
]);

// Very light stemmer: strip common English suffixes. Good enough for
// matching "crashing" with "crash" and "failures" with "failure".
export function stem(token) {
  if (token.length > 5 && token.endsWith('ing')) return token.slice(0, -3);
  if (token.length > 4 && token.endsWith('ed')) return token.slice(0, -2);
  // Strip "es" only where English actually adds it: after s, x, z, ch, sh
  // ("crashes" -> "crash"). Otherwise "pages" must become "page", not "pag".
  if (token.length > 4 && token.endsWith('es')) {
    const before = token.slice(-3, -2);
    if (before === 's' || before === 'x' || before === 'z' || token.endsWith('ches') || token.endsWith('shes')) {
      return token.slice(0, -2);
    }
  }
  if (token.length > 3 && token.endsWith('s') && !token.endsWith('ss')) return token.slice(0, -1);
  return token;
}

export function tokenize(text) {
  if (!text) return [];
  return String(text)
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 3 && !STOPWORDS.has(t))
    .map(stem);
}

// Convert a Jira ADF (rich text) document to plain text.
export function adfToText(adf) {
  if (!adf) return '';
  if (typeof adf === 'string') return adf;
  if (Array.isArray(adf)) return adf.map(adfToText).join(' ');
  if (typeof adf !== 'object') return '';
  if (adf.type === 'text') return adf.text || '';
  if (Array.isArray(adf.content)) return adf.content.map(adfToText).join(' ');
  return '';
}

// Full searchable text for an issue: summary + description + labels + components.
export function issueText(issue) {
  const parts = [
    issue.summary || '',
    adfToText(issue.description),
    ...(issue.labels || []),
    ...(issue.components || []).map((c) => (typeof c === 'string' ? c : c.name || '')),
  ];
  return parts.filter(Boolean).join(' ');
}

// TF-IDF vectors for a set of documents (each a token array).
// Returns [{ terms: Map<token, weight>, norm: number }] in input order.
export function tfidfVectors(docs) {
  const docCount = docs.length;
  const df = new Map();
  const termCounts = docs.map((tokens) => {
    const counts = new Map();
    for (const t of tokens) counts.set(t, (counts.get(t) || 0) + 1);
    for (const t of counts.keys()) df.set(t, (df.get(t) || 0) + 1);
    return counts;
  });
  return termCounts.map((counts, i) => {
    const total = docs[i].length || 1;
    const terms = new Map();
    let sumSq = 0;
    for (const [token, count] of counts) {
      const tf = count / total;
      const idf = Math.log((docCount + 1) / (df.get(token) + 1)) + 1;
      const weight = tf * idf;
      terms.set(token, weight);
      sumSq += weight * weight;
    }
    return { terms, norm: Math.sqrt(sumSq) || 1 };
  });
}

export function cosineSimilarity(a, b) {
  let dot = 0;
  const [small, large] = a.terms.size <= b.terms.size ? [a, b] : [b, a];
  for (const [token, weight] of small.terms) {
    const other = large.terms.get(token);
    if (other) dot += weight * other;
  }
  return dot / (a.norm * b.norm);
}

// Rank candidate issues by similarity to a target issue.
// Returns [{ key, summary, score, sharedTerms }] sorted by score desc.
export function findDuplicates(target, candidates, { minScore = POSSIBLE_DUPLICATE_THRESHOLD, maxResults = 5 } = {}) {
  const targetTokens = tokenize(issueText(target));
  if (targetTokens.length === 0) return [];
  const docs = [targetTokens, ...candidates.map((c) => tokenize(issueText(c)))];
  const vectors = tfidfVectors(docs);
  const ranked = candidates
    .map((candidate, i) => {
      const score = cosineSimilarity(vectors[0], vectors[i + 1]);
      const candidateTokens = new Set(docs[i + 1]);
      const sharedTerms = [...new Set(targetTokens)]
        .filter((t) => candidateTokens.has(t))
        .slice(0, 8);
      return { key: candidate.key, summary: candidate.summary || '', score: Math.round(score * 1000) / 1000, sharedTerms };
    })
    .filter((r) => r.score >= minScore)
    .sort((a, b) => b.score - a.score)
    .slice(0, maxResults);
  return ranked;
}

// Keywords that signal urgency in an issue's text.
const URGENCY_KEYWORDS = [
  'crash', 'outage', 'down', 'data loss', 'security', 'vulnerab', 'regression',
  'broken', 'fail', 'block', 'urgent', 'critical', 'breach', 'corrupt', 'leak',
];

const LABEL_KEYWORDS = [
  ['crash', 'bug'],
  ['exception', 'bug'],
  ['error', 'bug'],
  ['regression', 'bug'],
  ['slow', 'performance'],
  ['performance', 'performance'],
  ['timeout', 'performance'],
  ['doc', 'documentation'],
  ['typo', 'documentation'],
  ['accessib', 'accessibility'],
  ['security', 'security'],
  ['onboard', 'onboarding'],
];

function daysBetween(fromIso, toDate) {
  const from = new Date(fromIso).getTime();
  if (Number.isNaN(from)) return 0;
  return Math.max(0, Math.floor((toDate.getTime() - from) / 86400000));
}

// Score one issue and produce a triage verdict. Deterministic and explainable:
// every reason in the output names the signal that produced it.
export function scoreTriage(issue, context = {}, now = new Date()) {
  const text = issueText(issue).toLowerCase();
  const tokens = new Set(tokenize(issueText(issue)));
  const ageDays = daysBetween(issue.created, now);
  const daysSinceUpdate = daysBetween(issue.updated, now);
  const description = adfToText(issue.description).trim();
  const commentCount = issue.commentCount || 0;
  const linkCount = issue.linkCount || 0;
  const assigneeOpenCount = context.assigneeOpenCount;

  const reasons = [];
  const missingInfo = [];
  const riskFlags = [];
  const suggestedLabels = new Set(issue.labels || []);
  let score = 0; // urgency score; higher pushes the recommended priority up.

  // Urgency keywords in the text.
  const matchedUrgency = URGENCY_KEYWORDS.filter((k) => text.includes(k));
  if (matchedUrgency.length > 0) {
    score += 2;
    reasons.push(`Urgency keywords in text: ${matchedUrgency.slice(0, 4).join(', ')}`);
  }

  // Discussion and linkage signal importance.
  if (commentCount >= 10) {
    score += 1;
    reasons.push(`${commentCount} comments suggest this is actively discussed`);
  } else if (commentCount >= 5) {
    reasons.push(`${commentCount} comments`);
  }
  if (linkCount >= 3) {
    score += 1;
    reasons.push(`Linked to ${linkCount} other issues`);
  }

  // Age and staleness.
  if (daysSinceUpdate > STALE_DAYS) {
    riskFlags.push('stale');
    reasons.push(`No update for ${daysSinceUpdate} days (stale threshold ${STALE_DAYS})`);
  }
  if (ageDays > 180) {
    reasons.push(`Open for ${ageDays} days`);
  }

  // Missing information lowers confidence, never raises priority.
  let confidence = 0.85;
  if (!description) {
    missingInfo.push('description');
    confidence -= 0.2;
    reasons.push('No description — triage is based on the summary only');
  } else if (description.length < 40) {
    missingInfo.push('description detail');
    confidence -= 0.1;
    reasons.push('Description is very short');
  }
  if (!issue.assignee) {
    missingInfo.push('assignee');
    riskFlags.push('unassigned');
    confidence -= 0.1;
    reasons.push('No assignee');
  }
  if (!(issue.labels || []).length) missingInfo.push('labels');
  if (!(issue.components || []).length) missingInfo.push('component');

  // Assignee load.
  if (typeof assigneeOpenCount === 'number') {
    if (assigneeOpenCount > 15) {
      riskFlags.push('assignee-overloaded');
      reasons.push(`Assignee already has ${assigneeOpenCount} open issues`);
    } else {
      reasons.push(`Assignee has ${assigneeOpenCount} open issues`);
    }
  }

  // Suggested labels from keywords.
  for (const [keyword, label] of LABEL_KEYWORDS) {
    if (text.includes(keyword)) suggestedLabels.add(label);
  }
  if (!description) suggestedLabels.add('needs-info');
  if (daysSinceUpdate > STALE_DAYS) suggestedLabels.add('stale');
  if (tokens.has('crash') || tokens.has('regression')) suggestedLabels.add('bug');

  // Recommended priority: start from the current priority, bump for urgency.
  const currentIdx = PRIORITY_ORDER.indexOf(issue.priority || 'Medium');
  const baseIdx = currentIdx === -1 ? 2 : currentIdx;
  const bumpedIdx = Math.max(0, baseIdx - Math.min(score, 2));
  const recommendedPriority = PRIORITY_ORDER[bumpedIdx];
  if (bumpedIdx < baseIdx) {
    reasons.push(`Priority raised from ${PRIORITY_ORDER[baseIdx]} to ${recommendedPriority} by urgency signals`);
  }
  confidence = Math.max(0.3, Math.min(0.95, Math.round(confidence * 100) / 100));

  return {
    recommendedPriority,
    currentPriority: issue.priority || 'Medium',
    confidence,
    reasons,
    missingInfo,
    suggestedLabels: [...suggestedLabels].sort(),
    riskFlags,
    signals: {
      ageDays,
      daysSinceUpdate,
      commentCount,
      linkCount,
      assigneeOpenCount: assigneeOpenCount ?? null,
      urgencyKeywords: matchedUrgency,
    },
  };
}

// Summarise the health of an open backlog (array of normalized issues).
export function backlogHealth(issues, now = new Date()) {
  const total = issues.length;
  let unassigned = 0;
  let noDescription = 0;
  const stale = [];
  const byAssignee = new Map();
  const byStatus = new Map();

  for (const issue of issues) {
    if (!issue.assignee) unassigned += 1;
    if (!adfToText(issue.description).trim()) noDescription += 1;
    const daysSinceUpdate = daysBetween(issue.updated, now);
    if (daysSinceUpdate > STALE_DAYS) {
      stale.push({ key: issue.key, summary: issue.summary || '', daysSinceUpdate });
    }
    const name = issue.assignee?.displayName || 'Unassigned';
    byAssignee.set(name, (byAssignee.get(name) || 0) + 1);
    byStatus.set(issue.status || 'Unknown', (byStatus.get(issue.status || 'Unknown') || 0) + 1);
  }

  // Duplicate clusters: greedy grouping by pairwise similarity >= threshold.
  const clusters = [];
  if (issues.length > 1 && issues.length <= 100) {
    const vectors = tfidfVectors(issues.map((i) => tokenize(issueText(i))));
    const used = new Set();
    for (let i = 0; i < issues.length; i += 1) {
      if (used.has(i)) continue;
      const members = [i];
      for (let j = i + 1; j < issues.length; j += 1) {
        if (used.has(j)) continue;
        if (cosineSimilarity(vectors[i], vectors[j]) >= DUPLICATE_THRESHOLD) {
          members.push(j);
          used.add(j);
        }
      }
      if (members.length > 1) {
        used.add(i);
        clusters.push({
          representative: issues[i].key,
          members: members.map((m) => issues[m].key),
          maxScore: Math.round(
            Math.max(...members.slice(1).map((m) => cosineSimilarity(vectors[i], vectors[m]))) * 1000,
          ) / 1000,
        });
      }
    }
  }

  stale.sort((a, b) => b.daysSinceUpdate - a.daysSinceUpdate);
  const topAssignees = [...byAssignee.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([name, count]) => ({ name, openIssues: count }));

  return {
    total,
    unassigned,
    noDescription,
    staleCount: stale.length,
    staleIssues: stale.slice(0, 5),
    duplicateClusters: clusters,
    byStatus: Object.fromEntries(byStatus),
    topAssignees,
    generatedAt: now.toISOString(),
  };
}

export function clampInt(value, fallback, min, max) {
  const n = Number.parseInt(value, 10);
  if (Number.isNaN(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

export function parseLabels(value) {
  if (!value) return [];
  return String(value)
    .split(',')
    .map((s) => s.trim().toLowerCase().replace(/[^a-z0-9-_]/g, ''))
    .filter(Boolean);
}
