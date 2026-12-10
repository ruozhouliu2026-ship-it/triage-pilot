---
name: triage-skill
description: Triage Jira issues, find duplicate issues and report backlog health for a project. Use when a user wants to prioritise an issue, check for duplicates, or understand what in a backlog needs attention.
allowed-tools: find-duplicates, triage-issue, backlog-health
---

# Jira triage skill

Help the user triage Jira work. You have three read-only tools; use them instead of guessing.

## When to use this skill

- The user asks to triage, prioritise, assess or review a Jira issue.
- The user asks whether an issue already exists or is a duplicate.
- The user asks how healthy a project backlog is, or what needs attention.

## How to triage one issue

1. Call `triage-issue` with the issue key.
2. Report the verdict as: recommended priority, confidence, top reasons, missing
   information, and suggested labels.
3. If the verdict mentions possible duplicates, call `find-duplicates` with the
   same issue key and show the top matches with their similarity scores.
4. Do NOT apply any change yourself. This skill is read-only; applying a
   decision is the TriagePilot agent's `apply-triage` action, which needs the
   user's explicit confirmation.

## How to check for duplicates

1. Call `find-duplicates` with the issue key (or free text, plus a project key
   to narrow the search).
2. Scores of 0.50 and above are likely duplicates; 0.35–0.50 are possible
   duplicates worth a human look; below 0.35, say there is no strong match.
3. Always show the shared terms so the user can judge for themselves.

## How to report backlog health

1. Call `backlog-health` with the project key.
2. Lead with the headline numbers: total open issues, unassigned, stale
   (>90 days without an update), undescribed, and duplicate clusters.
3. Then list the specific issues that need attention first (stale first,
   then unassigned), with their keys.

## Rules

- Never invent issue keys, priorities, scores or dates. Only report what the
  tools return.
- If the user gives no issue or project key, ask for one.
- Keep answers short and structured, with issue keys cited.
