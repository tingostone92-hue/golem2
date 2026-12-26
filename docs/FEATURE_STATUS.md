# Feature status

**Works**: built, tested end to end by automated tests, and usable now. **Needs you**: built and tested against a pretend service, waiting for a sign-in or device only the owner has. **Partial** and **Not built** say what is missing.

## Requested capabilities

| Capability | Status | Notes |
| --- | --- | --- |
| Inbox | Works | Email of all accounts and Golem's own updates in one list. |
| Agent team and projects | Works, needs an AI key | Two teams: Apollo leads Productivity, Titan leads Development. High John can ask either lead. Tested with a pretend AI. How good the plan and the result are depends on your AI, and a project uses several requests of its limit. |
| Group Chat | Works, needs an AI key | Every message between agents that passes through Golem, by project. Tested with a pretend AI, Hermes and AgentMail, and with 5,000 messages. Emails that AgentMail sends later on a schedule do not show. |
| Lockers | Works | For every agent. Tested with a pretend AI. |
| Chronos | Works, needs an AI key | Tested with a pretend AI. How good its answers are depends on your AI. The Start project button on a real phone was not tried. |
| Shared memory of Chronos and Gid Bot | Needs you | Your Supermemory key and the switch in Chronos' locker. Tested against a pretend Supermemory. |
| Eshu and Gid Bot | Works | Inside Golem. Scripts, no AI needed. |
| Texting with High John | Needs you | Two Sendblue keys, a Cloudflare token and a Gemini key. Tested against a pretend Sendblue and Gemini, and in Cloudflare's local runtime. **No real text was sent.** Phone calls are not possible yet. |
| High John's memory | Works | Searches everything Golem keeps on this PC. In texts and calls it is off at first and needs the helper of 5.14 or newer. Supermemory is optional. Tested with pretend services. |
| Tutor bot's exact algebra | Works | Plus, minus, times, divided by, brackets and whole powers. No roots of letters, angles or geometry; there he says that he worked it out himself. On calls it needs Set up again once. |
| Video calls with High John and Tutor bot | Needs you | A Cloudflare token and a Gemini key. Tested against a pretend Gemini Live with a pretend camera and microphone, and in Cloudflare's local runtime. **No real call was made.** Not Apple FaceTime. High John's ring follows things in filmed tests; it was not tried on a real phone. |
| List of calls and token counter | Works | Voice calls in Golem and video calls. The tokens are what the AI provider reports. Only the words are kept. |
| Email from Eshu | Needs you | The key of the AgentMail account that has Eshu's inbox, your address and the switch, all in Eshu's locker. Tested against two pretend AgentMail accounts. No real email was sent. |
| Writing to Chronos, approving by email | Needs you | Their inboxes in your AgentMail, and a password for Gid Bot. Eshu has to be set up. Tested against a pretend AgentMail, with faked, old, repeated and wrong answers. No real email was sent. |
| Gid Bot approves alone | Works, off | Six kinds of changes to your own lists. |
| Briefing for Anansi | Partial | Written and saved as a note. Golem cannot reach Anansi, which has no way in for other programs. |
| Golem's habits | Works | 26 working and coding skills that come with each update. Tested with a pretend AI and a pretend Supermemory. How much better the answers get with a real AI has not been measured. |
| Update Requests (changes by ChatGPT) | Needs you | Request, prompt, email, watching, checks, approval, merging and publishing. Tested with a pretend ChatGPT, mailbox and GitHub. Needs the copy ChatGPT-Workspace, ChatGPT connected to it, and two keys. The real ChatGPT received a request and saved code on its branch; no request has gone all the way yet. |
| Classroom | Works, needs an AI key | Tested with a pretend AI and a pretend Supermemory. Not tried with a real AI yet. A lesson uses 3 to 6 AI requests, "Prove it" about 22. |
| Other AIs as the Teacher | Works, each needs its own key | Tested with pretend services. No real key of Claude, ChatGPT, Grok, DeepSeek, Groq or OpenRouter was tried. |
| Creations | Works, needs an AI key | Documents, code, web pages and SVG pictures with versions, like Claude's artifacts. Tested with a pretend AI. React components and Mermaid diagrams have no preview, and a page has no internet. |
| Creation boost and AI per project | Works, needs an AI key | Tested with pretend services, among them Google's answers at a used up limit. No real key was tried. The names of the free models change; when one is gone, Golem uses the next. |
| Testing what it made | Works, needs an AI key | Runs up to ten checks written by the AI from your request, and finds errors, empty pages, endless loops, wrong widths, UTC dates and missing labels. A check can be wrong or miss something. Tested with a pretend AI and a real answer of CodeBot. |
| Fix with Claude | Works | You copy and paste; Golem does not talk to Claude itself. Tested with a pretend answer. The notes help the AI, they do not retrain it. |
| Browser in tabs | Works | Inside Golem's window. Tested with a small website of its own, not on real websites. Downloads and pop-up sign-ins were not tested. |
| Side chat with the open page | Works, needs an AI key | Researcher, Chronos and Apollo. Tested with small pages and a pretend AI. A page drawn as a picture needs an AI that can see. |
| Browser accounts | Works, one check open | Separate sign-ins were tested with a pretend website. Google's own page opened with the address filled in; signing in to a real account was not tried, and Google may refuse it. |
| Email | Needs you | Your Google sign-in for each account. Reading, searching, folders, star, archive, drafts and sending were tested against a pretend Google with three accounts. A list shows the newest 200 emails; search reaches the rest. A school can block its account. |
| Progress, targets and the check before work is due | Works | Needs the Canvas access token to know what is turned in. Linking a Google Doc needs Google Docs in Plugins, and is not tried with a school account. |
| Idea to project, with CodeBot or ChatGPT | Works, needs an AI key | Golem does not talk to ChatGPT itself. You copy the prompt and paste the answer. |
| Research notes | Works, needs an AI key | Kept in Knowledge, shown under Productivity. |
| Grade this, beside a page in the Browser tab | Works, needs an AI key | Not tried with a real Google Doc or Canvas's own editor. A school can switch off downloads of a document; then it sees only a picture of the screen. |
| Rubrics and GradeBot's check | Works, needs an AI key | Rubrics come from Canvas with an access token, or are pasted. How well it judges depends on your AI. Compare it with graded work first. Not tried with a real Canvas rubric. |
| School, Grades, Planner | Works | Rebuilt from Golem 2 with the same data. |
| Usage | Needs you | Your keys. Tavily and Steel answer Golem, but no real key has been tried. Google offers no way to look up Gemini usage with a key, so Golem counts its own requests, by where they came from and by model, and links to Google. Gemini's free limits come from other sites until Google names one. Athena's count is read from its own file; tested with a made-up file. |
| Chat that can act | Works | Needs an AI key. Shows each step, asks first, can be stopped and undone. |
| Visual automation builder | Works | Mail, calendar and Canvas triggers need those accounts. "App launch" is one of the triggers; free browser events are not. |
| Knowledge Hub | Works | Full text search on the PC. "Search by meaning" asks the AI for related words; there is no vector index. |
| Memory review, versions, conflicts | Works | |
| Research assistant | Works, add a free search key | Web search itself has not been confirmed live: the online check hit Tavily's limit without a key. Quotes are checked against the page. Does not run pages that need JavaScript, and does not pass sign-ins, paywalls or robots rules. |
| Computer control | Works, one check open | The real helper is tested on Windows with Notepad. Taking over with a real mouse has not been tried by a person. |
| Voice, push to talk | Needs you | Tested with pretend sound. A real microphone has not been tried. |
| "Hey Golem" | Experimental, off | Not tested with a real voice. |
| Recruiting Center | Works | Live college sites and the live Scorecard answer in the online check, but no full research on real colleges has been reviewed by a person. |
| Reminders, briefings, checks | Works | Runs while Golem is open or by the clock. Not when the PC is off. |
| Supermemory | Needs you | Your Supermemory key. Sending, following changes, lookups in chat, forgetting, bringing back and deleting were tested against a pretend Supermemory. Not yet tried with a real key. |
| Hermes | Needs you | Your own Hermes Agent with its API server switched on. Tested against a pretend Hermes only. |
| When Golem speaks up | Works | Score, limit per day, quiet times, briefing, check-ins, conflicts, watches, open loops, learning. Tested with pretend days, not yet over real ones. |
| AgentMail | Needs you | Your AgentMail key. Reading, searching, labels, spam, trash, drafts, sending, sending later, files and managing inboxes were tested against a pretend AgentMail. Not yet tried with a real key. |
| Gmail and Google Calendar | Needs you | Your Google project and sign-in. Tested against a pretend Google. |
| Search bar | Works | Finds settings, tools, plugins, tabs, chats and Windows Settings pages. It matches words, not meaning. A school can block some Windows pages. |
| Plugins | Needs you | Your sign-in at each service. Installing, making, saving, libraries and signing in were tested end to end with pretend plugins, libraries and services. A live check used the real services without an account. Not tried: what each service does after you sign in, Golem with Claude's real libraries, a file saved by Golem in Claude itself, and the Zapier route. |
| Google Drive, Docs, Sheets, Slides, Tasks | Needs you | Your Google account. Google's servers answer Golem, but no real account has been connected yet. |
| Google Calendar by API key or secret link | Needs you | Your key or links. Read only. Tested against a pretend Google and with Google's own public holiday calendar. |
| Canvas | Needs you | Calendar link and Canvas emails. The access token way is built too, but many schools block tokens. |
| Turned-in check | Needs you | A Canvas access token, or it asks you. Tested with a pretend Canvas, not with a real school yet. |
| Phone app and sync | Needs you | Tested in a phone-size browser and with the relay in Cloudflare's local runtime. **Not tried on a real iPhone or Android phone yet, so do not count on it before you have.** |
| Phone alerts | Needs you | Encryption is tested. Arrival through Apple or Google is not. |
| Penthouse removal | Works | See [PENTHOUSE_REMOVAL.md](PENTHOUSE_REMOVAL.md). |
| Encrypted storage, vault, move from 2.2 | Works | Also tested with the installed app and the real Windows key store. |
| Backups, restore, crash and upgrade | Works | Tested on Windows with the installed app: killed, installed over, removed. |
| Installer | Works | For one user, no administrator rights. |
| Updates by itself | Needs you | Tested on Windows from an old version to a new one. Needs a read-only GitHub key once. Each update downloads the whole app, about 140 MB. |
| Signed installer | Not built | Needs a paid certificate. |

## Screens from Golem 2

Version 4.0 removed them. School, Grades and Planner were rebuilt. Golem Home, Lacrosse HQ, Basketball, WBA Investor, Food, Cars, Krillion, Highlights and the old Projects and Workspace have no page any more. **Their data was not deleted:** it stays encrypted on the PC and in backups, and Golem still uses the training and tournament lists in chats and reminders.

## Known limits

- Everything outside the PC depends on somebody else's service: limits, prices and rules can change.
- Search without a key uses Tavily's free access, which is limited. In the last online check Tavily answered that the limit was reached, so expect to add a free key for research to work reliably. Your search words go to Tavily. A free key raises the limit. Brave and SearXNG are other choices.
- The College Scorecard allows a few dozen searches an hour without a free key of your own.
- Slack, Zoom, Dropbox, Box, Figma, Gamma, Calendly and Asana only let in apps they approved themselves, so Golem cannot connect to them directly. Hooks, local servers and scripts inside plugins do not run, on purpose.
- Google has announced that from February 2027 AI assistants from outside should reach Gmail and Calendar through its MCP servers. Golem's own Gmail and Calendar still use the older way and should move before then.
- Golem is a privacy-minded app, not a safe. Someone who can use your unlocked Windows account can get at what you can get at.
- AI answers can be wrong. Research shows its sources so you can check.
- The security review was done by the same author as the code. Nobody independent has looked at it.

## Costs

Everything can run for free: Gemini's free tier, Ollama, Tavily, a Google Cloud project, College Scorecard and Cloudflare Workers all have a free level. The paid AI providers bill you directly and only if you add their key.
