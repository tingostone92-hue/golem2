# Phase 0: audit of Golem 2.2 and plan for 3.0

Date: 2026-12-22. Everything here was checked against the 2.2 package, not copied from its notes.

## 1. Source and baseline

| Item | Finding |
| --- | --- |
| Authoritative repo | `geegolem1-droid/golem2`. It held only a README; the app itself was the release asset `Golem-2.2-Desktop-Windows-x64.zip` on tag `Golemtag`. |
| Package | sha256 `6ce651ee62c85737739d1fe06f458bbe456fa6b4fe4d4cb673f3cfb8ea959bc2`, 706 files, Electron 40.10.6, app version 2.2.0 |
| Git history | None for the desktop app. This repo starts it (first commit = the 2.2 source). |
| Working branch | `claude/project-thread-jk1g29` |
| Older relatives | `TGG-` (the Claude-artifact Golem) shares `calendar-core.js`, `planner-core.js` and `sentry-boot.js` byte for byte. `golem-architecture` (Workforce, AEGIS) is separate and is not used here. |
| Build in 2.2 | `electron-builder --win nsis`, unsigned, no CI, no lockfile |
| Tests in 2.2 | `node tests/run.cjs`: all 7 suites pass on Linux with Node 22. The packaged self-test also needs the Windows canvas binary. |
| Smoke run | Started under Electron 40.10.6 on Linux. All views opened. One uncaught error at start: `drawImage ... width or height of 0`. |

The zip does not prove what was in anybody's working folder, only what shipped.

## 2. Feature inventory of 2.2

| Feature | Real status |
| --- | --- |
| Lacrosse HQ, tournaments and ramp, day plans, training log | Working |
| Recruiting lists (colleges, awards) | Working lists, no research |
| Highlight uploads | Links only; uploads need the Claude artifact runtime |
| Basketball, School, Grades | Views work; their data came from the Claude artifact's storage, so they are empty on desktop |
| Planner, reminders, day types | Working |
| Google Calendar, Gmail | **Unavailable** on desktop (needed Claude connectors) |
| Canvas | A link field only |
| WBA Investor, Food, Cars, Krillion | Working (Krillion needs an AI key) |
| Home chat | Working with a Gemini key. It cannot act; it only answers. |
| Memory tree and review inbox | Working |
| Workspace Center | Projects, tasks, documents, checklists work. Agents only create draft tasks while the window is open. |
| Research | Wikipedia search only |
| Computer mode, Golem Actions, widget mode, wake word, Piper | **Unavailable**. All need `claude.use('desktop')`, which never exists in the packaged app. |
| Dictation | Windows speech through a PowerShell one-liner |
| Sentry | Works, with the PIN hard-coded in the source |
| Penthouse | Working; to be removed |

## 3. Data inventory of 2.2

| Where | What | Protection in 2.2 |
| --- | --- | --- |
| localStorage `golem.v1` | All app data (settings, training, school, chats, log) | Plain text |
| localStorage `golem.gemini.key`, also possibly `settings.geminiKey` in `golem.v1` | Gemini API key | **Plain text** |
| localStorage `golem.memory`, `golem.system.memory` | Memories | Plain text |
| localStorage `golem.studio.v1`, `golem.memory.*`, `golem.models.v1`, `golem.voice.v2`, `golem.studio.prefs.v1` | Workspace records and preferences | Plain text |
| localStorage `golemSentry*`, `golemWidget*`, `golemWsize`, `golemCompWhere`, `golem.device` | Small flags | Plain text |
| localStorage `golem.penthouse.v1`, `golem.room.light`, photo view key | Penthouse | Plain text |
| `%APPDATA%\golem-desktop\memory.txt`, `system-memory.txt` | Memories, second copy | **Plain text** |
| Backups | Only when the owner presses Export | Plain JSON |

3.0 keeps the app name `golem-desktop`, so it opens the same data folder and can migrate it.

## 4. Penthouse removal inventory

Files (sha256 prefix, from the package):

```
4ac86f4adeed  penthouse-photo.css
55d9449cc91c  penthouse-photo.js
b242fc779f23  penthouse-tools.js
0b703574edc1  penthouse.css
160ef4f0c642  penthouse.js
05a97087e754  penthouse-photos/CREDITS.md
120f619385e1  penthouse-photos/day-residence.jpg
4447c9693644  penthouse-photos/evening-loft.jpg
975118332263  penthouse-photos/lounge.jpg
9750f6aca8ea  room-views/golem-room-front.png
058ace2c1379  room-views/golem-room-overview.png
0ed372644d7b  room-views/golem-room-side.png
7aa6bcb3152d  room-views/golem-room-top.png
```

References to remove: 3 stylesheet links and 3 scripts in `index.html`; the `GolemHost` bridge at the end of `app.js`; the "Penthouse controls" block in `experience.css`; the "Penthouse" button in `studio.js`; `package.json` build file list; `packaged-check.cjs`; the architecture notes and read-me. Stored data: `golem.penthouse.v1`, `golem.room.light`, the photo view key and `settings.homeStyle`. These are written to the encrypted pre-upgrade backup before removal.

Kept: the black-and-gold home, the lacrosse ball, the planet sky and the Memory Tree. None of them belong to Penthouse.

## 5. Risk register

| # | Risk found in 2.2 | Severity | Fix | Phase |
| --- | --- | --- | --- | --- |
| R1 | API key in plain localStorage, readable by any script in the page | High | Key lives in the main process, sealed with Windows DPAPI. The page never receives it. | 1 |
| R2 | Memories and all personal data in plain text on disk, twice | High | AES-256-GCM store, key sealed with DPAPI | 1 |
| R3 | Sentry PIN hash, the PIN itself and a name-pattern bypass were in the source | High | Removed. Owner sets a PIN; only a scrypt hash is stored, encrypted. | 1 |
| R4 | No Content-Security-Policy, page runs from `file://`, fonts load from Google | High | Private `golem://` scheme, strict CSP, bundled fonts | 1 |
| R5 | IPC handlers trust any sender and any argument; the page passes provider URL and key | High | One registry with a schema and sender check for every channel | 1 |
| R6 | `setWindowOpenHandler` only; navigation and permission requests unrestricted | Medium | Block navigation, deny permissions by default | 1 |
| R7 | Chat text can silently rewrite memory in one code path | Medium | Review inbox is the only path | 1 |
| R8 | Prompt injection: web, mail and documents share the prompt with instructions | High | Policy kept apart from data, external text fenced and marked untrusted, tools checked by the permission engine and not by the model | 1, 3 |
| R9 | Dormant code that writes and runs PowerShell scripts | High | Removed. Computer control is a typed helper with a fixed command list. | 1, 2 |
| R10 | Unsigned build, no lockfile, no CI | Medium | Lockfile, CI on Windows, checksums. Signing needs a paid certificate, so it stays open. | 7 |
| R11 | Losing the Windows profile loses the DPAPI key | Medium | Passphrase-protected backups with a restore test | 1 |
| R12 | Google "testing" OAuth apps lose their refresh token after 7 days | Low | Clear reconnect state, setup guide | 4 |
| R13 | School blocks Canvas access tokens | Medium | Calendar feed connector as well as the token one | 4 |
| R14 | Provider terms: Gemini API requires users to be 18+, and its free tier may use content for training and human review | High (owner decision) | Provider choice screen states this; no provider is pre-selected on new installs | 1 |

## 6. Architecture for 3.0

```
renderer (sandboxed, golem://app)            main process (privileged)
+-------------------------------+   typed   +--------------------------------------+
| shell: sidebar, chat, tabs    |<--IPC---->| ipc registry (schema + sender check)  |
| views: command, computer,     |  allow-   | permissions + approvals + audit log   |
| research, knowledge, mail,    |   list    | action registry (typed, levelled)     |
| automations, recruiting ...   |           |  ^ chat agent  ^ automations  ^ checks |
| legacy iframe (2.2 modules)   |           | encrypted store + vault + backups     |
+-------------------------------+           | connectors: AI, search, Google, Canvas|
        phone (PWA over HTTPS) <--sealed--->| sync server                           |
                                            +-----------------|--------------------+
                                                 GolemControl.exe (fixed commands)
```

Decisions:

1. **Keep the 2.2 modules, in their own frame.** Their 2,700-line script keeps working behind a small storage adapter. New features are separate modules, so nothing new lands in `app.js`.
2. **One action registry.** Chat, automations and background checks can only call typed actions. Each action has a level from 0 to 4, and the permission engine decides, never the model.
3. **Encrypted JSON collections instead of SQLite.** The data is a few megabytes. Encrypting SQLite needs a native module, and plain SQLite would put memories back on disk in clear text. Search runs in memory.
4. **Background work lives in the main process** with a tray icon, so closing the window does not hide what is running.

## 7. Phases and file ownership

| Phase | Work | Owns |
| --- | --- | --- |
| 1 | Penthouse out, encrypted store, vault, migration, permissions, audit, IPC, new shell | `src/main/core`, `src/main/ai`, `src/renderer/shell`, `src/renderer/legacy` |
| 2 | Computer helper, sessions, voice | `native`, `src/main/computer`, `src/main/voice` |
| 3 | Command Center, Knowledge Hub, research | `src/main/knowledge`, `src/main/research` |
| 4 | Gmail, Calendar, Canvas, proactive engine, automations | `src/main/integrations`, `src/main/proactive`, `src/main/automation` |
| 5 | Recruiting Center | `src/main/recruiting` |
| 6 | Phone pairing and sync | `src/main/sync`, `src/mobile` |
| 7 | Windows CI, hardening, installer, docs | `.github`, `tests`, `docs` |

The handoff suggests a team of agents. One lead does all of it here, in order, so there are no parallel edits to reconcile. The cost is that security work has no independent reviewer; Phase 7 records that openly.
