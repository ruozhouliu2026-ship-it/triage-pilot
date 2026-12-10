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
test/                         # node:test suites (24 tests)
test-support/fixtures.js      # fixture Jira issues
docs/
  DEVPOST.md                  # submission text (title, description, category)
  DEMO-VIDEO-PLAN.md          # shot-by-shot plan for the <5 min demo video
  SETUP.md                    # exact remaining steps (accounts, deploy, submit)
```

## Testing (no Atlassian account needed)

```bash
npm install
npm test        # 24 tests, all passing — pure logic + handlers with a fake Jira client
```

`forge lint` / `forge deploy` / `forge install` need an Atlassian login
(see `docs/SETUP.md`) — they could not be run while building. The manifest was
validated offline instead: YAML parses, every module cross-reference resolves
(agent → actions/skills, skill → tools, panel → resource/resolver), and both
the backend and the frontend bundle cleanly with esbuild.

## Cost

$0. No Forge LLM usage (the code never calls the Forge LLM APIs), no external
APIs, no stored secrets. The only scopes are `read:jira-work` and
`write:jira-work`.

## Status

Built 2026-12-06. Not yet deployed or submitted — see `docs/SETUP.md` for the
remaining steps. Deadline: **Dec 23, 2026 04:00 CST**.
