# TriagePilot — a Rovo agent for Jira issue triage

**Codegeist 2026 — Apps for Software Teams · Bonus: Best Agents (Rovo/Assignable agents)**

Backlog triage that actually understands what matters. TriagePilot is a Forge app
that adds a Rovo agent to Jira. It triages issues, finds duplicates and reports
backlog health — with deterministic, explainable analysis and **no Forge LLM
calls, no external services, no API keys, and no cost to run**.

## What it does

Chat with TriagePilot in Rovo Chat (or open the **TriagePilot** panel on any
Jira issue):

| Ask | What happens |
| --- | --- |
| "Triage PROJ-123" | A verdict: recommended priority, confidence, the reasons behind it, missing information, suggested labels and risk flags (stale, unassigned, overloaded assignee). |
| "Is PROJ-123 a duplicate?" | Ranked duplicate candidates with similarity scores (TF-IDF cosine) and the terms they share. Scores ≥ 0.50 are likely duplicates. |
| "How healthy is our backlog?" | Stale (>90 days untouched), unassigned, undescribed and likely-duplicate issues, plus per-assignee load for a project. |
| "Apply that triage" | After you confirm the exact changes, it sets the priority, adds labels and leaves a summary comment on the issue. |

A reusable `rovo:skill` (`triage-skill`) packages the three read-only tools so
other Rovo agents can invoke them too.

## How it works (no LLM of its own)

Rovo itself does the language understanding. All analysis is deterministic code
in `src/triage.js`:

- **Duplicate detection** — TF-IDF vectors over summary + description + labels +
  components, cosine similarity, ranked with shared terms shown.
- **Triage scoring** — transparent signal weights: urgency keywords
  (crash, outage, regression, …), comment/link activity, age and staleness,
  assignee workload. Every reason in the verdict names its signal.
- **Backlog health** — counts plus greedy duplicate clustering over the open
  backlog (up to 100 issues).

The Forge functions only call the Jira REST API as the chatting user
(`api.asUser()`), so the agent can never see or change more than you can.

## Project layout

```
manifest.yml                  # rovo:agent + rovo:skill + 4 actions + jira:issuePanel
package.json
prompts/agent.md              # the Rovo agent's instructions
prompts/icon.svg              # agent avatar
skills/triage-skill/SKILL.md  # reusable skill (Agent Skills spec)
src/
  index.js                    # Rovo action handlers + issue-panel resolver
  jira.js                     # Jira REST client (search, get, update, comment)
  triage.js                   # pure logic: similarity, scoring, health
  frontend/index.jsx          # issue panel UI (UI Kit 2, @forge/react)
test/                         # node:test suites (31 tests)
test-support/fixtures.js      # fixture Jira issues
docs/
  DEVPOST.md                  # submission text (title, description, category)
  DEMO-VIDEO-PLAN.md          # shot-by-shot plan for the <5 min demo video
  SETUP.md                    # exact remaining steps (accounts, deploy, submit)
```

## Testing (no Atlassian account needed)

```bash
npm install
npm test        # 31 tests, all passing — pure logic + handlers with a fake Jira client
```

## Install it on your Jira site

TriagePilot is deployed and installed on the demo site
<https://ruofanliu2026.atlassian.net> (Jira, development environment).
To run it on your own site:

```bash
npm install -g @forge/cli
forge login                 # Atlassian email + Forge API token
cd triage-pilot
npm install
forge deploy                # development environment
forge install --site <your-site>.atlassian.net --product jira
```

Then in Jira: open **Rovo Chat** → agent selector → **TriagePilot** → Enable,
and ask e.g. "Triage PROJ-123". Or open any issue and click the
**TriagePilot** panel button. No configuration, API keys or payment needed —
the only scopes are `read:jira-work` and `write:jira-work`.

## Cost

$0. No Forge LLM usage (the code never calls the Forge LLM APIs), no external
APIs, no stored secrets. The only scopes are `read:jira-work` and
`write:jira-work`.

## Status

Deployed and installed on <https://ruofanliu2026.atlassian.net> (Jira,
development environment) on 2026-12-15; `forge lint` clean, 31/31 tests
passing. Codegeist 2026 submission deadline: **Dec 23, 2026 04:00 CST**.
