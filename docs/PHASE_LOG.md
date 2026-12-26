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

## Phase 6: Phone companion

- A web app for the phone's Home Screen, served by the PC: chat, push to talk, today's plan, alerts, approvals, notes, recruiting. Off until the owner switches it on.
- Pairing: a code that works for five minutes and one phone, five tries, the same six digit number on both screens, and Allow on the PC. The key is agreed between the two and never sent.
- Every message is sealed (AES-256-GCM) and counts once. The owner picks what each phone sees. Private notes, private chats, memories, files and sign-ins are never sent.
- Disconnecting works at once. The next time that phone calls, it is told to erase its copy.
- Two routes: a relay in the owner's own free Cloudflare account (works anywhere, with alerts, no open port on the PC) or home Wi-Fi only.
- Offline: the phone keeps a locked copy and a list of changes. Each change runs once. If both sides changed the same thing, the PC version stays, both are told, and the phone version can still be used.
- An action that reaches outside Golem still needs its own yes, on the phone too.
- Checks: 7 new unit tests, 2 new whole-app tests with a real browser in phone size, screenshots. The relay was also run in Cloudflare's own local runtime: refusal of a wrong token, 5.5 MB messages, 25 second waits, 20 at once, takeover by a newer connection, flood limit.
- Not checked here: a real iPhone or Android phone, the live Cloudflare service, and alerts arriving through Apple or Google.

## Phase 7: Hardening and release

- Security review with fixes: Electron 45 instead of the unsupported 40, app file integrity and no Node mode in the installed app, a safer robots.txt reader, a time limit for slow websites. See [THREAT_MODEL.md](THREAT_MODEL.md).
- The installer test caught a real fault: with one Electron fuse off, the installed app could not read Golem 2.2 data. Fixed, and that step is now part of every installer build.
- The app test on Windows also found a real fault: opening Computer settings right after stopping speech could leave the page empty, because Golem reused a helper that was closing. Fixed, with its own test.
- On Windows, covered test windows stop drawing, which made some app tests hang. The test setup now prevents that, and a release is only published after every test passes.
- Installer built by GitHub Actions on Windows and tested there: install without administrator rights, take over 2.2 data with the real Windows key store, kill, install again over it, remove. The data survives each step.
- Speed with 5,000 tasks and 2,000 notes: store opens in under 0.1 s, first search 0.3 s, later ones 0.02 s, backup 0.07 s.
- Licences and known problems of every shipped package checked: 0 known problems.
- Guides, feature status, architecture, threat model, change log and the way back written.
- Not done: signed installer (needs a paid certificate), a review by somebody independent, a test on a real phone and by hand on the owner's PC.
- Release run: every Windows test and the installer test passed, and v3.0.0 was published as a pre-release. Online check: reading a web page and official college data worked; web search without a key was refused by Tavily (limit reached), so live search is not confirmed.

## After the release

- 3.0.1: chat with Gemini. Every action is now checked against Gemini's rules.
- 3.0.2: updates by itself. Tested on Windows with the installed app: an old version finds the new one, downloads it, restarts into it after one click, and the data is still there. After each release a check downloads the published version from the private repository with a key.
- 3.1.0: plugins. 10 unit tests and 2 app tests against pretend services, and a live check with Golem's own code against every real service in the store, without an account.
- 3.2.0: search bar. Two app tests, one of which compares its list with every settings page.
- 3.3.0: Google Calendar by API key or secret link. 6 unit tests, 1 app test, and an online check that reads Google's public holiday calendar and sends a wrong key.
- 3.4.0: plugins as packages in Claude's format. 8 unit tests and 2 more app tests with pretend packages, libraries and services.
- 4.0.0: new layout with four sections, school, grades and planner rebuilt, agent team with projects, email for several accounts, Usage page. The Golem 2 screens are gone, their data is kept. 10 new unit tests and 4 new app tests with a pretend AI, Google, Tavily and Steel.
- 4.1.0: AgentMail accounts, files in email, reply to all, forward. 9 unit tests and 2 app tests with a pretend AgentMail, and an online check that the real service answers and refuses a wrong key.
- 4.2.0: Supermemory. 6 unit tests and 1 app test with a pretend Supermemory, and an online check that sends every kind of request Golem makes to the real service with a wrong key. The service checks a request before the key, so this proves the requests are written correctly.
- 4.1.0 was tested on Windows but never published: a push during its run seems to have blocked the release. 4.2.0 contains it.
- 4.3.0: liquid glass. 2 app tests: it is drawn, follows the window and switches off, and text contrast is measured at noon and at sunset in dark, light and frosted.
- 4.4.0: the ball on a new chat, one inbox in Email, projects as conversations, looping in agents, Hermes, Gmail-like reading. 5 unit tests and 4 app tests, with a pretend Hermes that follows the request format in Hermes' own source code. Not tried with a real Hermes.
- 4.5.0: when Golem speaks up, after the owner's proactiveness blueprint. 18 unit tests, among them the blueprint's own score examples, and 3 app tests. Not tried over real days with real mail: the scores are a starting point and the marks in the briefing tune them.
- 4.6.0: the Chats menu and Creations. The first Windows run found that a stuck page could go on using the computer after it was closed; Golem now ends it. 12 unit tests and 3 app tests. One app test tries to break out of a creation: the parent window, the network, pop-ups, the microphone, leaving the page, and an endless loop. Not tried with a real Gemini key.
- 4.7.0: the Classroom. 20 unit tests and 4 app tests with a pretend AI and a pretend Supermemory. Not tried with a real AI: the owner chose to publish first and run the first real lesson in the app.
- 4.8.0: picking the Teacher. 3 unit tests and 1 app test with pretend services. No real key of Claude, ChatGPT, Grok, DeepSeek, Groq or OpenRouter was tried.
- 4.9.0: the creation boost, the AI per project, testing what was made, and Fix with Claude, together with Golem's own habits. 18 unit tests and 6 app tests with pretend services. Working on it showed that no Copy button had worked: Electron asks twice, and one of the two answers was no. No real key was tried.
- 4.10.0: checks that really run, lessons for agents that write code, pages that keep their data. It began with the owner's test: the same request before and after 4.9 gave about the same result, because the page was typed into the answer and so never tested, and the wrong habit went along. 6 new unit tests and 2 app tests, one with the mistakes of that answer. Usage split by source with limits, and Athena's count: 2 unit tests and 1 app test. The Windows tests found an old phone bug: a new note did not open until the PC had it. Whether a real AI does better is for the owner's next test.
- 4.11.0: Update Requests, where ChatGPT writes changes and the owner approves them: CodeBot, the emails, the watcher, the rules, Approve, and the Publish job with the way back. 15 unit tests, among them the release tool in a pretend repository, and 1 app test with a pretend GitHub, mailbox and ChatGPT. The way of a publish runs on real Windows with a pretend change, except the last step. The real ChatGPT, a real email and a real key were not part of it.
- 4.12.0 (never published by itself, part of 4.13.0): CodeBot's memory card, better fix prompts and the Update Request Center. It began with the first real request, ucu6hu, which failed three times: a syntax error, an old test that contradicted the request, and a renamed menu entry. The new log reader was tried on the real logs of those runs. 5 unit tests more; the app tests of update requests and of the menus cover the rest. Whether ChatGPT does better with it shows only at the next real request.
- 4.13.0: the Group Chat, step 2 of the owner's agent chain. 13 unit tests, 1 for the stopped Hermes prompt, and 3 app tests, one with 5,000 messages. Tested with a pretend AI, Hermes and AgentMail only. Lockers, Chronos, Eshu, Gid Bot and one allowance for a whole task are still to come.
- 5.0.0: steps 3 to 7 of the owner's agent chain: lockers, Chronos, Eshu, Gid Bot, the briefing for Anansi. 36 new unit tests and new app tests, with a pretend AI, AgentMail and Supermemory. The free limits, a real email, a real key and a real AI were not part of it. Found on the way: a project counted as done although the test of its page had failed, and AgentMail's label for unchecked mail does not prove a sender, so the DMARC result is used.
- 5.6.0: the browser as a tab in Golem's window, and accounts for it. It began with the owner's request; on the way it turned out that the browser window of 5.5.1 was refused by Golem's own sender check, so none of its buttons worked. 7 unit tests and 2 app tests with a small website of its own. Not tried: a real sign-in to Google, real websites, Windows.
- 5.7.0: the turned-in check, the first of nine updates in the owner's plan for the agent departments. Golem kept only done or not done from Canvas and spoke of due dates, not of hand-ins. 16 unit tests against a pretend Canvas with a clock of its own, in two time zones, and 2 app tests. Found on the way: the same title every week mixed up its days, a zero for missing work counted as done, and one class that could not be read lost its assignments. The owner's training time left the public code. Not tried: a real school's Canvas, and whether that school allows tokens.
- 5.8.0: one sender for everything Golem emails the owner, the second of nine updates in the owner's plan for the agent departments. Eshu's inbox is in an AgentMail account of its own, so Golem can hold a second key that only the crew's mail code uses. 10 unit tests with two pretend AgentMail accounts and 1 app test. Gid Bot's questions and the answers of Chronos leave from Eshu too, and only their own inboxes still receive. Not tried: a real key, a real email, and whether every mail app sends the answer to Gid Bot's inbox when the question comes from Eshu's.
- 5.9.0: texting with High John, the third update for the agent departments, moved ahead at the owner's request. Golem could not answer with the PC off, so a small helper in the owner's own Cloudflare account does, set up like the phone relay. 10 unit tests that run the uploaded helper against a pretend Sendblue, Cloudflare and Gemini, 1 app test, and one run in Cloudflare's local runtime. Not tried: a real number, a real text, the live Cloudflare service, and how fast Gemini answers there. Phone calls need a phone service of their own.
- 5.10.0: video calls with High John and Tutor bot, at the owner's request ahead of Departments. Apple offers no way for an app to answer FaceTime, so the call is a part of its own that any way in can use, and the first way in is a private web page. 11 unit tests that run the uploaded helper against a pretend Gemini Live, 1 app test with the real page and a pretend camera and microphone, and one run in Cloudflare's local runtime. Not tried: a real Gemini Live call, a real iPhone, real Cloudflare, how well it reads handwriting, and what Google really bills.
- 5.11.0: the departments, the fifth update in the build plan. Titan is new, Study coach became Tutor bot, and Operator stays, under Titan. The ids of the old agents were kept instead of moving saved data. 9 unit tests, 1 app test, and one for the save that an installer test of 5.10.0 lost once. Not tried: how well a real AI picks between the two leads.
- 5.12.0: the loading animations, the sixth update in the build plan. SVG moved by CSS, no timers and no pictures to load. Agents the owner added keep the plain ring. 1 app test.
- 5.13.0: research beside the browser, Tutor bot's voice, the ring on video calls, the list of calls and the token counter, all asked for by the owner on Dec 26. The ring is a small tracker of our own (corners followed forwards and backwards, then compared with how the thing looked), because a library would have weighed megabytes on a phone. In nine scenes made from real photos it stayed on the thing in 97 to 100 percent of the pictures, and in the app test it was never more than an eighth of the card off. 10 unit tests, 3 app tests. Not tried: a real phone, real boxes from Gemini, how the voices really sound, and French with them.
- 5.14.0: High John's memory, asked for by the owner on Dec 26 and put right after 5.13. The search is Golem's own word search, kept up to date part by part, so nothing is copied and no AI is asked to look: 20 ms with 8,000 messages here, 0.4 s the first time. Only the owner's own words come along by themselves, because text of others would make every change ask first and could carry orders. The copy for texts and calls was chosen over a direct line to the PC so that it works with the PC off. 7 unit tests, 1 app test. Not tried: real Supermemory from the helper, and real talks.
- 5.15.0: rubric grading, update 9 in the build plan. Canvas sends the rubric along with the list of assignments that Golem already reads, so no extra requests. Kept: the checks, not the work. Sentences that name a grade are taken out by code, whatever the AI says, and a quote that is not in the work is dropped. 7 unit tests, 1 app test. Not tried: a real Canvas rubric, and how well a real AI judges.
- 5.16.0: Before it is due, update 10 in the build plan. The chain: turned in, then logged and silent. Not turned in: Progress report bot looks at what was said, the linked document and its length. Finished: GradeBot, by itself only with the switch. Then one message with the stage. Paper is never called missing. 7 unit tests, 1 app test. Not tried: a real Google Doc from a school account.
- 5.17.0: Grade as I work, update 11 in the build plan. The work of an editor is told apart from the page around it, so instructions on the page do not reach GradeBot. 2 unit tests, 1 app test with real pages. Not tried: a real Google Doc or a real Canvas editor.
- 5.18.0: Idea to project, update 12 in the build plan. Pasted code counts as text from outside in every step, runs only closed off, and is not used before the owner's yes in Golem. Approving it by email is off. 4 unit tests, 2 app tests. Not tried: a real answer from ChatGPT.
- 6.4.7: Tutor bot, update 13 and the last one in the build plan. The exact algebra is one file without imports, used in Golem and put into the helper online (version 5). The shower is a canvas over the window that takes no clicks; the mark for it is set only after the right PIN and used up once. 5 unit tests, 1 app test. Not tried: how often Gemini really calls check_math.
