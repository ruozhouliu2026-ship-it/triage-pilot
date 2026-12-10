# Codegeist 2026 — Devpost submission materials for TriagePilot

> Copy these into the Devpost submission form. Do not submit before the app is
> deployed and the demo video is recorded (see SETUP.md).

## Project title

TriagePilot — a Rovo agent that triages Jira issues

## Tagline

Backlog triage that actually understands what matters.

## Category

**Apps for Software Teams**

## Bonus prizes

**Best Agents — Rovo/Assignable agents.** The app defines a `rovo:agent`
module (TriagePilot), a reusable `rovo:skill` module (`triage-skill`) and four
`rovo:action` modules (`find-duplicates`, `triage-issue`, `backlog-health`,
`apply-triage`) that other agents can invoke as tools.

## Description

Every software team has the same problem: a backlog full of issues nobody has
triaged. Duplicates pile up, urgent bugs hide behind a "Medium" priority set
months ago, and the person who could fix something is already carrying 20 open
issues. Triage is important, repetitive, and almost never gets done.

TriagePilot is a Rovo agent for Jira that does the first pass of triage for
you. Ask it in Rovo Chat — or open its panel on any issue — and it will:

- **Triage an issue**: recommend a priority with a confidence score, and show
  the exact reasons (urgency keywords, comment activity, linked issues, age,
  staleness, assignee workload), the missing information, and suggested labels.
- **Find duplicates**: rank likely duplicates by text similarity and show the
  shared terms, so a human can judge in seconds instead of searching for an
  hour.
- **Report backlog health**: stale, unassigned, undescribed and
  likely-duplicate issues for a whole project, plus who is overloaded.
- **Apply the decision**: after you confirm the exact changes, it sets the
  priority, adds labels and leaves a summary comment on the issue.

What makes it different: every verdict is explainable — each reason names the
signal that produced it, and every score can be traced to the underlying
issues. And it costs nothing to run: the analysis is deterministic code
(TF-IDF similarity and transparent signal weights), not LLM calls. There are
no Forge LLM calls, no external services and no API keys in this app.

## How it meets the technology requirement

Built on Atlassian Forge. It integrates with Jira through a `rovo:agent`
module, four `action` modules backed by Forge functions calling the Jira REST
API as the chatting user, a reusable `rovo:skill` module, and a
`jira:issuePanel` module (UI Kit 2) that shows the triage verdict on the issue
view. Rovo provides the language understanding; the Forge functions do the
computation.

## Built with

Forge, Rovo, Jira REST API, UI Kit 2 (@forge/react), Node.js 24.

## Links (fill in at submission time)

- Installation link for judges: _<paste the Forge sharing link — see SETUP.md>_
- Public code repository: _<paste the GitHub repo URL>_
- Demo video (YouTube, public, under 5 minutes): _<paste the YouTube link>_

## Testing instructions for judges

1. Open the installation link and install TriagePilot on your test site.
2. In Jira, open Rovo Chat, pick the **TriagePilot** agent and enable it.
3. Try: "Triage PROJ-123", "Find duplicates of PROJ-123", "How healthy is
   the PROJ backlog?", then "Apply that triage" (it shows the exact changes
   and asks you to confirm first).
4. Open any issue and click the **TriagePilot** panel button to see the same
   verdict inline.
5. No configuration is needed. The app needs no API keys and makes no
   external calls.
