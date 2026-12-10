# Remaining steps for liu — TriagePilot / Codegeist 2026

Deadline: **Dec 23, 2026 04:00 CST** (Dec 22, 12:00 PT). Everything below is
free; do not enter any payment information anywhere.

## 1. Accounts (you, ~15 minutes)

1. **Devpost account (free)** — sign up at devpost.com and click "Join
   Hackathon" on https://codegeist2026.devpost.com.
2. **Atlassian account + free developer site** — sign up at
   https://developer.atlassian.com/cloud/ for a free Atlassian Cloud
   Developer License. Then provision a demo site with seeded data and Rovo
   included: run `forge site` from the CLI (docs: "Build a Jira comments
   summarizer" tutorial notes demo sites include enterprise editions of Jira,
   Confluence, JSM and Rovo). If Rovo is not available on the free dev site,
   start a free Standard/Premium trial on a test site instead — trials
   include Rovo; check at signup whether a card is asked for and do not enter
   one.

## 2. Deploy the app (~20 minutes)

From `~/workspace/codegeist-forge-app/triage-pilot/`:

```bash
export XDG_CONFIG_HOME=/tmp/forge-config   # only needed on this VM (config dir quirk)
forge login                                # or set FORGE_EMAIL + FORGE_API_TOKEN
forge register                             # replaces the placeholder app id in manifest.yml
npm install
forge deploy
forge install                              # pick the dev/demo site, approve scopes
```

Then in Jira: open Rovo Chat → agent selector → Browse Agents → find
**TriagePilot** → Enable.

Note: `forge lint` on CLI 16 requires login, so it could not be run while
building. The manifest was validated offline instead (YAML parses, all
cross-references resolve, backend + frontend bundle cleanly, 24 unit tests
pass). If `forge lint` flags anything after login, fix it and re-deploy —
the likely candidates are the `integer` input types and the `resource:`
prompt/icon references, which follow the current docs but are version
sensitive.

## 3. Test the four flows (~15 minutes)

- "Triage PROJ-123" / "Find duplicates of PROJ-123" / "How healthy is the
  PROJ backlog?" / "Apply that triage" (confirm the changes first).
- Open an issue → TriagePilot panel button → verdict inline.
- Check `forge logs` if anything looks off.

## 4. Public code repo (~10 minutes)

Create a public GitHub repo (e.g. `ruozhouliu2026-ship-it/triage-pilot`),
push this directory (MIT license — add a LICENSE file if the repo needs one;
the code is original work), and use its URL in the Devpost form.

## 5. Demo video (~1 hour)

Follow `docs/DEMO-VIDEO-PLAN.md`. Record under 5 minutes, upload to YouTube
as **Public**.

## 6. Installation link for judges (~10 minutes)

Follow https://developer.atlassian.com/platform/forge/distribute-your-apps/#start-sharing-your-app
to create a sharing/installation link, and paste it into the Devpost form.

## 7. Submit on Devpost (before Dec 23, 04:00 CST)

Fill the form with `docs/DEVPOST.md` (title, tagline, description, category
**Apps for Software Teams**, bonus **Best Agents — Rovo/Assignable agents**),
the installation link, the repo URL and the YouTube link.

## Notes

- **No Forge LLM usage**: the code never calls Forge LLM APIs, so there is
  nothing to pay for. Rovo's own language understanding is part of Rovo.
- **Scopes**: only `read:jira-work` and `write:jira-work`.
- **app.rovo metadata**: from Jan 5, 2027, apps with a `rovo:skill` module
  must also define `app.rovo` metadata. The hackathon closes Dec 22, 2026,
  so it is not needed for this submission; add it before any deploy after
  Jan 5, 2027 if the app is kept.
- **Known limitation**: duplicate search scans the 50 most recently updated
  open issues in the project (Forge action data limit is 5 MB). For very
  large backlogs it can miss older duplicates; the keyword pre-filter in
  `src/index.js` mitigates this.
