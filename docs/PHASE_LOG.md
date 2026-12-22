# Phase log

What was built in each phase and how it was checked. The state of every feature is in [FEATURE_STATUS.md](FEATURE_STATUS.md).

## Phase 0: audit

See [PHASE_0_AUDIT.md](PHASE_0_AUDIT.md).

## Phase 1: foundations

Built
- Penthouse, its photos and its settings are gone from the source and the package. Old Penthouse data only survives inside the sealed pre-upgrade backup.
- Encrypted storage for everything (AES-256-GCM, key wrapped by Windows DPAPI). API keys live in a separate vault that only the main process can read.
- Move from 2.2: copy, sealed backup, read back from disk, compare. The API key leaves plain storage at once; the other old copies go only after a yes.
- Permission levels 0 to 4 per area, approval cards tied to the exact input, an activity log with reasons, undo for list changes, a pause switch.
- New window modelled on the Claude desktop app, with the Golem 2 tabs in the sidebar. Chat can act through tools, shows each step, and can be stopped.
- Memory with a review inbox, sources, versions, conflicts and undo.
- Sentry lock with the owner's own PIN, hashed. The PIN that was in the 2.2 source is gone.
- Reminders run in the background process, with Done and Snooze.
- Backups: daily, before big changes, and passphrase-protected exports.

Checked
- `npm test` and `npm run test:e2e`: all pass. The upgrade test makes a real 2.2 style profile, upgrades it, and searches every byte on disk for the old key and memories.

Changed on purpose
- Sample items are no longer added on a new install.
- Golem Actions (free PowerShell scripts) and the old Computer mode did not work in 2.2 and were removed. Phase 2 replaces them with a fixed list of typed commands.
- Spell check is off, because Chromium would download word lists from Google.

## Phase 2: computer control and voice

- A small Windows helper (C#, `helper/`) reads the screen through UI Automation, clicks, types and listens. It has no command that runs programs from a path or a command line, and it refuses terminals, password managers, system security windows and Golem's own windows.
- Sessions: plan first, step by step, visible bar and frame, pause, stop key, stop on real mouse or keyboard input, stop on lock, result checked by looking again before Golem says it worked.
- Voice: press to talk, conversation mode, two speech engines, interruption, microphone light. "Hey Golem" is off by default and marked experimental.
- Checks: unit tests with a pretend helper, the whole app on Linux with the pretend helper, and the real helper against real Notepad on Windows in GitHub Actions.
- Not checked: a hand on a real mouse taking over, a real microphone and the wake phrase. They need the owner's PC.

## Phase 3: Command Center, Knowledge and research

- Command Center: eleven parts that can be moved, widened, hidden and brought back. Every part shows real data or says what is missing.
- Knowledge: one search over everything with filters, documents and notes (PDF, Word, text, web pages), versions, links, private items that never go to an AI, a map, duplicates and old items, 30-day trash.
- Research: search, read, compare, report. A fact is kept only when its exact quote is on the page and its numbers are in the quote. Pages are treated as untrusted. Private network addresses, sign-ins, paywalls and pages closed by robots rules are refused.
- Checks: 11 new unit tests and 2 new whole-app tests with a pretend internet, plus screenshots of each screen.
- Not checked here: real sites, because the build machine has no open internet.

## Phase 4: Gmail, Canvas, automations and background work

- Google: the owner registers their own free Google app, then signs in on Google's page. Golem's mailbox and the owner's account are separate, each with its own choice of what Golem may do. Sign-ins are encrypted by Windows and can be revoked.
- Inbox: sorted mail, search, conversations as plain text, drafts. Sending always shows the exact email and asks. Security codes are never stored or shown.
- Canvas: calendar link, Canvas emails, and an access token for schools that allow one. Read only.
- Automations: a visual builder with triggers, conditions, branches, loops, waits and AI steps, a fixed list of actions, test runs that change nothing, history, versions, and approvals that survive a restart.
- Background checks: briefings, deadlines, math tests, bedtime, calendar, inbox, follow-ups and Canvas. Each shows what it looks at, when it last ran and why it told you something.
- Checks: 14 new unit tests and 2 new whole-app tests against a pretend Google and Canvas, plus screenshots.
- Not checked here: real Google and Canvas accounts. They need the owner's sign-in.

## Phase 5: Recruiting Center

- Schools with status (your own ones too), next step, contacts, history, notes, fit with reasons, and side by side comparison.
- Two ways to find colleges: official College Scorecard data, and a web search that lists a school only with the exact words that prove it has the team.
- Research per school: team, coaches, contacts, roster, needs, camps, admissions, cost, aid, deadlines, news. Each fact keeps its quote, page and check date. Pages about the other team or another school are left out. Missing things are listed as missing.
- Weekly page check: each saved quote is looked up again without an AI. A quote that is gone is marked, logged and reported.
- Athlete profile: only what the owner types or accepts. Emails use only the profile and sourced facts, addresses come only from a page or the owner, and any number or link that is in neither is pointed out. Sending goes through the same exact-message check as other mail.
- Checks: 5 new unit tests, 1 new whole-app test, screenshots.
- Not checked here: live college sites and the live Scorecard, because the build machine has no open internet.
