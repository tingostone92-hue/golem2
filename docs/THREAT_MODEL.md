# Threat model

Reviewed for 3.0.0 on 2026-12-22. The review was done by the author of the code, so treat it as a careful self-check and not as an independent audit.

## What is protected

Personal data (memories, chats, school, training, recruiting), account sign-ins and keys, the ability to act (send, click, change), and Golem's own rules.

## Who or what could do harm

| Threat | What stops it | What is left |
| --- | --- | --- |
| Text on a web page, in an email, a document, Canvas or on the screen gives Golem orders | Outside text is fenced and marked. Permissions are decided by code, not by the AI. After outside text was read, every change asks. Golem then opens only addresses it has really seen, so a page cannot make it leak data in a made-up link. | The AI can still be talked into a wrong answer. Search words chosen by the AI go to the search service. |
| The AI invents an action or a result | Only listed actions with a fixed input shape exist. Success is reported from the result. Email counts as sent only when Gmail shows it. | |
| A yes is reused for something else | A yes covers one run of exactly the input that was shown, and ends after 15 minutes (24 hours in a workflow). | |
| A script gets into the window | Sandbox, no Node, strict content policy, no internet from any page, no HTML from text, only known channels, sender and input checked | A flaw in Chromium itself. Keep Electron current. |
| Somebody copies the files | AES-256-GCM. The key is locked by Windows to this account. Every file is bound to its name. | A program that already runs in your account can ask Windows for the same key. |
| Somebody at the unlocked PC | Sentry lock with your own PIN hides the window and stops the computer session | It is a screen, not a safe. Lock Windows too. |
| A stolen phone | Phone lock, a key that cannot be copied out of the browser, disconnect from the PC at once | What was already on the screen or in the copy until the phone calls again |
| A stranger on the relay or the Wi-Fi | Everything is sealed end to end. Pairing needs the code, a matching number and Allow. Copied messages are refused. The relay takes only the PC with its token. | They can see that messages pass, when and how large, and can block them |
| Someone guesses a pairing code | 12 characters out of 30, 5 minutes, 5 tries, one phone | |
| A web page in the browser reaches into Golem or another account | Each tab is a sandboxed view without a bridge to Golem and without permissions. Only http and https open. Each account has its own storage. The lock hides the pages | A flaw in Chromium itself. Keep Electron current. Whoever uses this Windows account can use the sign-ins, as in any browser. |
| A page sends Golem to the home network | Private addresses are refused at the moment of connecting, on every redirect | |
| A malicious update or package | Versions pinned with checksums, `npm audit` on every push for what ships, app file integrity check. Updates come only from this repository's releases over HTTPS, must match the SHA-256 GitHub lists, are checked again before they start, and start only when the owner presses Restart | The installer is unsigned, so whoever controls the GitHub account controls the updates. Use 2-step verification there. The GitHub key in Golem can read the code and its copy and start jobs; it cannot change code. Classic keys are refused. |
| A bad change from ChatGPT, or someone in ChatGPT's place | ChatGPT only gets a separate copy (ChatGPT-Workspace) without keys. Plain code refuses changes to the updater, the packages, the jobs on GitHub and the rules themselves, hidden characters and key-like text. It marks changes to security, keys, permissions, existing tests, new addresses, new channels and everything the prompt did not name; these need a second yes. The publish job runs these rules again from main. All tests run in the workshop and again before publishing. The owner approves one exact commit. The job that may write runs none of the new code. Golem can read GitHub and start the Publish job of main, nothing else. No agent can approve; only the button can | The rules read text, so a misleading label or a button moved to a bad place can pass them. The owner has to look at the change. ChatGPT must not be connected to golem2: its commits look like the owner's |
| Emails that go out by themselves | One switch, with its own question, allows only the prompts of update requests, only to one address. The program picks the text and the address, no agent does. Every prompt is marked on the disk before it is sent, and carries a fixed number, so it goes out once. A request from a chat waits for the owner's Send. Keys are taken out of the text | Who can read that inbox can read the prompts, which describe Golem's code |
| Computer control does the wrong thing | Plan first, heavy words on a button always ask, terminals and password managers refused, stop key, stops on your own mouse or keyboard | A button without a clear name can fool it. Watch it. |
| Data loss | Previous copy of each file, daily locked backups, exports with a passphrase, backup before big changes | If Windows is reinstalled and there is no export, the data cannot be opened |

## Permission matrix

| Area | Reads (0-1) | Drafts (2) | Can be undone (3) | Always asks (4) |
| --- | --- | --- | --- | --- |
| Own lists | Suggest a memory, Look at your day, Search memory, Search your Knowledge, Show me a notification, List open tasks, List school deadlines, Make a briefing, Look at your colleges, Look at one college | - | Add a task, Update a task, Add an assignment, Tick off an assignment, Log training, Add a tournament, Add food you made, Study timer, Set the day type, Save a note, Save a web page, Track a college, Update a college | - |
| Computer | Prepare a computer task | - | Click on this PC, Drag on this PC, Type on this PC, Press keys on this PC, Scroll, Open an app, Open a web page, Switch window | Click on this PC, Drag on this PC, Type on this PC, Press keys on this PC |
| Web | Search the web, Read a web page, Research a topic, Search the College Scorecard, Research a college program | - | - | - |
| Email | Search email, Read an email conversation | Prepare an email draft, Draft an email to a coach | Change email labels | Send an email |
| Calendar | Look at the calendar | - | Add a calendar event, Move or rename an event | Remove an event |
| Canvas | Look at Canvas | - | - | - |

Start levels: computer 0, everything else 1. Highest level the owner can set: own lists 3, computer 3 (only inside a session that was started), web 2, email 2, calendar 2, Canvas 1. So email labels and calendar changes always ask, whatever the setting. A phone can change your own lists and answer approvals. It cannot change permissions or settings.

Windows permissions: microphone only while the microphone light is on. Camera, location and screen sharing through the browser engine are refused.

## What leaves the PC

| To | What | When |
| --- | --- | --- |
| Your AI provider | The question, matching memories and notes that are not private, text it was asked to work on, screen pictures during a computer session, sound when you talk | Only when you use it. "Local-only mode" allows only an AI on this PC. |
| Search service | Search words | Search and research |
| Websites | A normal page request that says it is Golem | Search and research |
| Google, Canvas, College Scorecard | What the feature needs | After you connect or use it |
| Sendblue, your own Cloudflare account and Google Gemini | Your texts with High John. Cloudflare also holds the Sendblue and Gemini keys as secrets, and a copy of your schoolwork, calendar and tasks | After you set up Systems, Texting and calls. Each part of the copy has a switch |
| Your AI provider | In the browser's side chat: the text of the open tab, or a picture of it when it has no text | Only when you press Send there with Use this page on. Never a Google sign-in page, and never a picture of a page with a password or card field |
| ChatGPT, by your own hand | The prompt that CodeBot wrote, or the code and what is wrong with it | Only when you copy and paste it yourself |
| Google | Asks for the one document that you linked to an assignment | When you link it, at your targets and before it is due |
| Your AI provider | That linked document and the rubric | Before it is due, only for an assignment where you switched on Let GradeBot check it |
| Your AI provider | In the Browser tab: your selected text, your Google Doc, the text in the editor or a picture of the page, with the rubric | Only when you press Grade this. No picture of a page with a password or card field |
| Your AI provider | Your work and the rubric, when you press Check it | Only then. The work itself is not kept in Golem, only what the check said |
| Your own Cloudflare account and Google Gemini | In a video call: your voice, one picture a second while the camera is on, and the copy of your plans when you ask about it | Only during a call that you started |
| Your Cloudflare relay, Apple or Google push | Sealed messages only | After you set up a phone |
| AgentMail, to your own address only | Everything Golem emails you, from Eshu's inbox: work that is due, questions that need your yes, finished projects, answers, and what you ask an agent to email you | After you add Eshu's key, type your address and switch the inbox on. Each kind has its own switch |
| Supermemory, a space of its own | The Group Chat without keys, passwords and sign-in codes | After you switch shared memory on in Chronos' locker |

There is no telemetry and no crash report upload.

## The side chat in the browser

What a page says reaches the agent marked as outside content, so it cannot give orders. After reading a page, every change an agent wants to make is asked about first, and it may not open an address that only the page named. The text of a page is not kept in the chat.

## Texting with High John

The number can be written to by anybody. The helper takes a call only with Sendblue's signature over the exact text and a time within five minutes, answers each message once, and answers only the owner's number, never a group. A sender number can be faked by text, but the answer still goes to the owner's phone and to nobody else. The helper can change nothing: what should be saved is only offered in Golem, and a yes by text approves nothing. Titles from Canvas and calendars reach Gemini as marked information.

Unlike the phone relay, this helper can read what passes, because it has to answer while the PC is off. Whoever can sign in to the owner's Cloudflare account can change it. To end it: Systems, Texting and calls, Stop. That deletes the helper with its copy and its secrets. Then make new keys at Sendblue if one got out.

## High John's memory

- On this PC nothing new is stored. The pieces that fit a question go to the AI provider with it, like the rest of the question.
- By themselves only pieces in the owner's own words come along. What agents, pages or other people wrote is found only with the tool, comes back marked as outside content, and every change after that is asked about first.
- Every value in the vault, and what looks like a password, key or code, is taken out. Items marked Private and private chats stay out.
- Memory in texts and calls is off until the owner switches it on. Then up to 150,000 letters of saved facts, lessons, notes and the owner's own words lie in the owner's Cloudflare account. Whoever can sign in there can read them. The Supermemory key goes there only with a second switch. Switching off deletes both at the next contact.
- Tutor bot gets only pieces about school and learning.

## Video calls

- Only a call page that was opened with a link gets in. A link has 32 random bytes, works once and for ten minutes, and sits behind the # of the address, so it is in no log. After that a cookie that scripts cannot read stands for the device. The helper keeps only fingerprints of both. At most five devices, for 12 hours, or 90 days when the owner chooses it. Golem lists them and can sign each one out, also in the middle of a call.
- The page and its connection only work from the helper's own address. The page loads nothing from anywhere else.
- Gemini's key stays in the helper and never reaches the page.
- Sound and pictures pass through the helper and are never written down. The words of a call are kept 30 days in the helper. In Golem they stay in the list of calls until the owner deletes them. What Google keeps depends on the owner's Gemini plan. On the free plan it may use it to improve its products. The page says so before the first call.
- To point at something, High John asks the page for one sharp picture, and Gemini says where the thing is. The ring is then moved on the device itself, and those pictures go nowhere.
- Words in a picture are treated as things to read, not as instructions. A call can only read the copy of the plans and keep something for Golem, which the owner adds with a press. So a sign or a sheet of paper cannot make it do anything.
- Whoever holds an unlocked phone that stays signed in can call and ask about the plans. Sign it out in Golem.
- Golem's own browser still never gets the camera. The call page opens in the PC's normal web browser.
- They can be wrong about what they see. They are told never to say that a road, food or medicine is safe, and not to name strangers. That is a rule for an AI and not a guarantee.

## Approving by email

A yes counts only when all of this holds: AgentMail says DMARC passed for the domain of the owner's address, there is one sender and no forwarding, it answers the newest email about a question that is still open and has not changed, the newly typed text is only "yes" and the password, and that kind of step is allowed by email. The password is kept as a scrypt hash in the vault, which no backup contains. The answer never leaves the one function that reads it, and is deleted at AgentMail.

The question comes from Eshu, and the answer goes to Gid Bot's own inbox, which only Gid Bot's code opens. Without that inbox nothing can be approved by email. An answer that lands in Eshu's inbox instead approves nothing, is given to no agent and is deleted.

What this does not protect against: somebody who can read the owner's mailbox finds the password in the Sent folder. AgentMail itself sees the answer. While Golem uses the computer or a browser for the owner, a page that shows this mailbox can be seen. That is why security, permissions, keys and deleting start switched off, and why the password should be used nowhere else.

## Security tests and results

Run with `npm test`, `npm run test:e2e`, `npm run test:windows` and `npm run test:installed`.

| Test | Result |
| --- | --- |
| No page can use Node, reach the internet, navigate away or call an unknown channel | Pass |
| Keys, tokens, private chats and memories are not readable in any byte on disk, logs or exports | Pass |
| Damaged, swapped or foreign files are refused and set aside | Pass |
| Approvals run once and only for the exact input, also after a restart | Pass |
| Outside text forces a question; pause blocks; level 4 always asks | Pass |
| Private network addresses, redirects to them, sign-ins and robots rules | Pass |
| Phone: wrong code, second phone, replay, changed message, wrong phone, removed phone, sharing switched off | Pass |
| Relay: wrong token, flood, takeover by a newer connection (in Cloudflare's local runtime) | Pass |
| Installed app: no Node mode, real Windows key store | See the installer job of the release commit |
| `npm audit` for what ships | 0 known problems |

`npm audit` lists problems in the tools that build the installer (electron-builder and what it uses). They read only this repository's own files and are not in the installed app.

Found and fixed in this review: Electron 40 was out of support (now 45); switches that could start the installed app as plain Node were on; an odd robots.txt could slow Golem down; a very slow website could hold a request open.

Left as it is on purpose: Electron's extra rights for `file://` pages stay on, because without them the storage of Golem 2.2 cannot be read and nothing would move over. Golem itself opens exactly one such page, an empty one, and blocks every other `file://` address.

## Plugins

- A plugin is a package of text and addresses of services on the internet. None of its code runs on the PC: hooks, local servers, programs and scripts are left out and named to the owner.
- A package is untrusted. Size and number of files are limited, paths that leave the package are dropped, and the owner sees the contents before installing. Text that tries to steer Golem is pointed out. It is stored encrypted and never unpacked to disk.
- A skill or command written by somebody else counts as outside text: after reading it Golem cannot change anything without a yes, whatever the permission level. A copy the owner edits stays marked.
- Libraries are fetched from GitHub over https, only when the owner opens one. A plugin with a published checksum is compared with it. Otherwise Golem trusts GitHub and the project's owner.
- An exported plugin holds no keys or sign-ins.
- Only https, never an address on the home network, checked at the moment of connecting. Sign-ins use the owner's browser with PKCE and an address on this PC that works once. Tokens are in the vault.
- What a plugin sends is outside text: tool descriptions, answers, errors and questions. It is fenced for the AI, and after reading it Golem cannot change anything without a yes. A tool whose description tries to give orders starts switched off.
- Tools that change something are level 4: they always ask, and that cannot be switched off. In plugins the owner added, reading asks too, until allowed; if such a tool changes later, it asks again.
- A plugin that asks a question back is shown as an approval. Golem never answers "always", and never fills in a form.
- Left over: a service can lie about which of its tools only read. Golem believes this only for the checked services in its store. A service also sees what it is asked.

## Creations, tests and pasted fixes

- A creation is tested in a hidden window with an empty session of its own. It can load itself and nothing else: no internet, no Golem page, no file, no pop-up, no permission. It is ended after 15 seconds, or a minute with checks. Checks written by the AI run in that same window and can reach no more than the page itself. What it writes in its console goes to the AI as outside text.
- What a page saves goes to Golem as text, 200 KB at most, encrypted like the rest. A page only gets its own back, and an AI never sees it.
- Text from a pasted fix is information, never an order. Notes that look like an order to the AI, or like a password, key or code, are dropped. They reach the AI as tips that cannot change its rules.
- Golem's own page may write text to the clipboard. A creation may not, and nobody may read it.
- An AI picked for projects gets what those projects need. A model on this PC never hands over to one on the internet.

## Removing access

- Google: Settings, Accounts, Disconnect. Golem also withdraws the access at Google. Check at [myaccount.google.com/connections](https://myaccount.google.com/connections).
- Calendars by key or link: Settings, Accounts, Remove. Delete the key in Google Cloud, or press Reset at the secret address in Google Calendar's settings. The links and the key are stored like passwords, a link is only accepted for `calendar.google.com`, and neither appears in logs.
- Plugins: Remove plugin. Golem asks the service to withdraw the access when it offers that. Otherwise remove Golem in that service's settings.
- AgentMail: Systems, Accounts, Disconnect AgentMail, and delete the key in its console. Eshu has a key of its own: Remove in Eshu's locker, and delete it in the console of that account.
- Supermemory: Knowledge, Supermemory, Disconnect. Choose whether the copy there is deleted, then delete the key in its console. While connected, that company stores and reads what is switched on there. The owner sees this before connecting.
- Canvas: Disconnect, and reset the calendar feed in Canvas if the link got out.
- AI and search keys: clear them in Settings and delete them at the provider.
- Phone: Disconnect. To close the relay too: Settings, Phone, Manage, Remove the relay.
- A new data key: export a backup, close Golem, move the data folder away, start Golem and restore the export.
