# Architecture

## The whole picture

```mermaid
flowchart LR
  subgraph PC[Windows PC]
    subgraph R[Window: sandboxed, no Node, no internet]
      SH[Shell: chat and pages] --- LG[Frame: Golem 2 tabs]
    end
    subgraph M[Main process: holds the data and all rights]
      IPC[IPC gate: known channel, right sender, valid input]
      ACT[Action list] --> PERM[Permissions and approvals] --> LOG[Activity log]
      CHAT[Chat] --> ACT
      AUTO[Automations] --> ACT
      CHECKS[Background checks]
      STORE[(Encrypted store)] --- VAULT[(Vault, locked by Windows)]
      CON[Connectors: AI, search, web, Google, Canvas, Scorecard]
      PH[Phone gate]
    end
    H[GolemControl.exe: fixed list of commands]
    SH <-->|typed calls| IPC --> CHAT & STORE
    ACT --> CON & H & STORE
  end
  CON <-->|HTTPS| NET[Services the owner connected]
  PH <-->|sealed messages| REL[Relay in the owner's own Cloudflare] <--> MOB[Phone app]
```

## Where things are

| Folder | Holds |
| --- | --- |
| `src/main/core` | Store, vault, permissions, actions, audit log, backups, move from 2.2, IPC gate |
| `src/main/ai` | Providers, chat loop, fixed instructions. `boost.cjs` picks the model for projects and creations and moves on at a limit |
| `src/main/creations` | What Golem makes, with versions. `tryout.cjs` tests a page in a hidden window with its own empty session, `checks.cjs` holds what is checked, `fixes.cjs` takes a fixed version back and keeps the notes |
| `src/main/classroom` | Lessons (`lessons.cjs`), the group chat with the Teacher (`class.cjs`) and the test (`proof.cjs`). `team.brief()` adds an agent's lessons wherever it works |
| `src/main/groupchat` | The Group Chat: every message between agents, written down by code hooks in the team, chats, approvals, Hermes, update requests, AgentMail and the Classroom. A chat is stored as parts of 200 messages (`gc-<chat>-<n>`) |
| `src/main/lockers` | What the owner allows each agent. `Permissions.decide` asks here before every step |
| `src/main/texts` | Texting with High John. `john-worker.js` runs in the owner's own Cloudflare account and answers while the PC is off, `texts.cjs` sets it up, sends it the copy of the plans and fetches the conversation. `live-worker.js` is put into the same helper: `Call` is a live line to Gemini that does not know where sound and pictures come from, `Door` is the way in, today the private page in `live/`. Another way in only has to make a `Call` and give it an `out`. `live/track.js` keeps High John's ring on a thing, on the device of the caller |
| `src/main/knowledge/streams.cjs` | High John's memory: one word search over everything Golem keeps, read again part by part when it changes. `few()` for each question, `look()` for the tool look_back, `copy()` for the helper online. `john.cjs` connects it |
| `src/main/school/algebra.cjs` | Exact algebra with fractions of whole numbers, for the tool `check_math`. No imports, because `texts.cjs` also puts it into the helper online |
| `src/main/voice/calls.cjs` | The list of calls. Video calls come from the helper with an id of their own, voice calls are a talk in an agent's chat |
| `src/main/crew` | Chronos, Eshu and Gid Bot. `rule.cjs` is the fixed approval rule, `results.cjs` reads the real test results, `gidbot.cjs` watches and asks, `post.cjs` sends every email to the owner from Eshu's inbox and reads the three inboxes, `news.cjs` decides what is emailed without being asked for, `memory.cjs` the shared memory, `briefing.cjs` the text for Anansi. `install.cjs` ends a project in a fixed order |
| `src/main/habits` | Working and coding skills that ship with the app. How they are kept up to date: [HABITS.md](HABITS.md) |
| `src/main/browser.cjs` | The browser: one view per tab, drawn on top of the window where `browser-page.js` says there is room. One storage partition per account. The views have no preload, no permissions, and only http and https. `read()` takes the text of the open tab for a question in the side chat, in a world of its own that the page cannot see |
| `src/main/computer`, `helper/` | Computer sessions; the C# helper |
| `src/main/voice` | Speech to text (Windows or the AI provider) |
| `src/main/knowledge`, `research` | Library, search, web reading, research |
| `src/main/integrations` | Google, mail, AgentMail, calendar, Canvas |
| `src/main/plugins` | Plugins. `package.cjs` reads and writes Claude's format, `packs.cjs` keeps the installed ones, `plugins.cjs` is the MCP client: sign-in and turning a service's tools into Golem actions |
| `src/main/automation`, `proactive` | Workflows; background checks |
| `src/main/recruiting` | Schools, Scorecard, research per school, coach drafts |
| `src/main/phone`, `src/phone` | Pairing, sealed messages, links; the phone app |
| `src/main/crew/orders.cjs` | Code from ChatGPT: CodeBot's prompt, the pasted answer, its test, Gid Bot's question. `team.waits` pauses the project between tasks until the code is there |
| `src/main/research/topics.cjs` | Research notes: library notes with the source `research`, by topic |
| `src/main/school/beside.cjs`, `browser.cjs` `work()` | Grade this: guesses the assignment of a page and hands the owner's own text on it to GradeBot |
| `src/main/school/progress.cjs` | How far each assignment is, its targets and its linked Google Doc. `look(id)` gives one of four stages, and the turned-in check words its message from that. AI only through GradeBot, and by itself only with the switch of that assignment |
| `src/main/school/rubrics.cjs`, `grader.cjs`, `work.cjs` | RubricChaser keeps rubrics from what the Canvas reader gets anyway. GradeBot's check is one request with one JSON answer, cleaned by code: every line exactly once, only quotes that are in the work, no grades. `send` takes any AI |
| `src/main/school`, `agents`, `usage` | School, grades and planner; the agent team and its projects; how much of each service is used |
| `src/renderer/shell` | The window. `app.js` holds the four sections, `sky.js` the starry sky behind them |

A new part plugs in with one line in `src/main/features.cjs` and one in `src/renderer/shell/js/features.js`.

## How an action runs

```mermaid
sequenceDiagram
  participant A as AI or automation
  participant X as Action list
  participant P as Permissions
  participant O as Owner
  A->>X: name and input
  X->>X: check the input against the action's schema
  X->>P: level, area, was outside text read?
  alt allowed
    P-->>X: go
  else needs a yes
    P->>O: exact action and input
    O-->>P: yes, for this one time
    P-->>X: only if the input is still the same
  else blocked
    P-->>A: reason
  end
  X->>X: run, check the result, write the log
  X-->>A: what really happened
```

## Decisions

**Desktop control: a small helper with UI Automation.** It is a separate C# program with a fixed list of commands (look, click, type, scroll, open an app from the Start menu, and so on). It has no command that takes a path or a command line. It reads Windows' own accessibility tree first and uses pictures as a second source. Each session goes look, plan, act, look again. *Not chosen:* native Node modules (hard to build and sign) and PowerShell (too powerful).

**Background work: in the main process, with an icon by the clock.** Checks and workflows are saved with their next run, so a restart catches up once and never repeats a finished step. *Not chosen:* a Windows service, because it needs administrator rights and hides what runs.

**Gmail and Calendar: Google's official APIs with the owner's own OAuth app.** Sign-in is in the normal browser with PKCE and a one-time local address. Golem asks only for the permissions that were ticked. It checks for changes on a schedule, because push would need a server. *Not chosen:* IMAP with an app password, which gives full access.

**Calendars without a sign-in: an API key or the secret iCal link.** Asked for by the owner. A key only opens public calendars, so private ones use Google's own secret address. Read only. `ical.js` reads the files. A calendar that a connected account shows too is taken from the account.

**Liquid glass: painted once, not blurred live.** `glass.js` paints the big panes on one canvas from the sky picture, with bent edges and limited brightness, and only again when the sky or the layout changes. Scrolling therefore costs nothing extra. Only small floating things use a live lens (an SVG displacement filter as backdrop).

**Supermemory: a second home for memory, not the only one.** `knowledge/supermemory.cjs` compares what should be there with what it sent and sends the difference, so a lost connection repairs itself. The store on this PC stays the original. Documents and web pages go in as search-only material, so nothing is ever learned from text by other people. Facts it worked out reach the AI marked as not confirmed, and passages of outside text are fenced like any other. Every text passes the credential filter first. A lookup may take 3.5 seconds, then Golem answers without it. *Not chosen:* Supermemory as the only store, because an outage or a full free plan would leave Golem without a memory.

**AgentMail: its REST API with the owner's key.** The key is in the vault and only `agentmail.cjs` uses it. What the key may do decides which buttons show. `mail.cjs` treats both kinds of account the same, so the approval for sending is one path. A send carries an idempotency key, so a lost answer never sends twice. Golem's AI cannot delete email or manage inboxes. *Not chosen:* webhooks, which need a server.

**Canvas: calendar link and emails first, token where allowed.** All read only.

**Memory: suggestions wait for the owner.** Outside text never becomes a memory by itself. Every memory has a source, versions and an undo.

**Storage: encrypted JSON files instead of SQLite.** The data is a few megabytes and fits in memory. With 5,000 tasks and 2,000 notes the store opens in under 0.1 seconds, a first search takes about 0.3 seconds and later ones about 0.02. Encrypting SQLite would need a native module.

**Phone: a web app served by the PC.** One codebase for iPhone and Android, no app store, no fee, and updates arrive with the PC. The cost: alerts work only from the Home Screen, there is no hotword and no background microphone, and the PC must be on.

**Sync: the PC is the source of truth.** The phone holds a locked copy and a list of changes. Each change has an id and what the phone last saw, so it runs once and a clash is noticed. The relay sees sizes and times, never content.

**Relay: in the owner's own account.** Nobody has to pay for or trust a shared server, and nothing on the PC has to be opened to the internet.

**Changes by ChatGPT: a second repository and a button.** The free plan of GitHub cannot protect a branch in a private repository, and ChatGPT's commits carry the owner's name. So ChatGPT works in a copy, ChatGPT-Workspace. `src/main/workshop/rules.cjs` decides what a change may touch, both in the app and in the jobs. `publish.yml` in golem2 is started by Approve in Golem, or by hand, with the full commit id: it fetches that commit, runs the rules, makes one release commit with `tools/workshop.cjs`, sends it as a file to `build.yml` for all tests and the installer, and only then a last job that runs no new code stores the commit on main and publishes. Afterwards main is copied to the workshop. Going back is the same way with the code of an older version under a higher number. The rules and jobs themselves never go back.

**Departments.** `src/main/agents/team.cjs` holds both teams (`DEPTS`). Apollo keeps the id `orchestrator` and Tutor bot the id `coach`, so projects, lockers and lessons from before still fit. A project stores its `lead`; one without it is Apollo's and may use everybody. `Team.ask()` lets High John (`golem`) ask a lead in a chat that is not kept, with tools that only look things up.

**Update requests: roles and code.** Titan and CodeBot are roles in `src/main/workshop/workshop.cjs`. Every step between them is plain code; the AI writes only the words of a prompt (`prompt.cjs`) and of a summary. `map.cjs` reads the file list of one commit and downloads only files that differ from the ones in this Golem. The states of a request are saved after every step. Later the same chain can build new apps: a request then needs another repository, another prompt and another last step (copying into Creations). The repository is a parameter of `read`, and the rules get a list of files, so only those three parts change. That is not built yet.

## Build

`npm ci`, `npm run helper`, `npm run dist` on Windows with Node 24 and .NET. Versions are pinned in `package-lock.json`. GitHub Actions runs all tests on Windows for every push. A commit message with `[installer]` also builds the installer and tests it: install, take over 2.2 data, kill, install again, remove. `[publish-test]` tries the whole way of a publish with a pretend change, except the last step. Nothing in a commit message can publish: that is only the Publish job.

`safeStorage` calls without `Async` are deprecated and go away in Electron 46. Change them in `src/main/main.cjs` before that upgrade.
