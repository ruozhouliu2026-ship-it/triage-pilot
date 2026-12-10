# Demo video plan — TriagePilot (under 5 minutes, YouTube, public)

Record on the free Atlassian dev/demo site with seeded Jira data (see
SETUP.md). Use a real project with a messy backlog so the numbers are real.
1080p screen capture, no music, no third-party trademarks. Total target: ~4:30.

## Shot list

| Time | Shot | Narration (say this) |
| --- | --- | --- |
| 0:00–0:20 | Title card + Jira backlog on screen | "Every team has a backlog nobody triaged. TriagePilot is a Rovo agent that does the first pass for you." |
| 0:20–1:20 | Rovo Chat: pick TriagePilot, ask "Triage PROJ-101" | Show the verdict appearing: recommended priority Highest, confidence, reasons (crash keyword, 12 comments, 3 linked issues), missing info. "Every reason names its signal — nothing is a black box." |
| 1:20–2:10 | Same chat: "Is PROJ-101 a duplicate?" | Show ranked duplicates with scores and shared terms. "0.50 and above means likely duplicate. The human still decides." |
| 2:10–3:00 | Same chat: "How healthy is the PROJ backlog?" | Show the health report: stale, unassigned, undescribed counts, duplicate clusters, overloaded assignees. |
| 3:00–3:50 | Same chat: "Apply that triage" | Show the agent presenting the exact changes, you confirming, then the issue in Jira with the new priority, labels and summary comment. |
| 3:50–4:20 | Open an issue, click the TriagePilot panel button | "The same verdict, inline on the issue — no chat needed." |
| 4:20–4:45 | Wrap-up over the manifest/code (brief) | "Built on Forge: one Rovo agent, one reusable skill, four actions, one issue panel. Deterministic analysis — no Forge LLM calls, no external services, no API keys, nothing to pay for." |
| 4:45–4:55 | End card | App name, Codegeist 2026, installation link in the video description. |

## Recording checklist

- [ ] Dev site has Rovo enabled and TriagePilot installed + agent enabled.
- [ ] Seed project has at least: one crash-type bug with comments/links, one
      near-duplicate pair, one stale unassigned issue, one overloaded assignee.
- [ ] Rehearse the four chat prompts once before recording.
- [ ] Capture at 1080p, system audio off, microphone narration only.
- [ ] Keep the whole video under 5:00 — judges are not required to watch
      beyond five minutes.
- [ ] Upload to YouTube as **Public** and paste the link into the Devpost
      submission form.
