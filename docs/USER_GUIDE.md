# Golem: how to use it

## Install

1. Run `Golem-Setup-4.8.0.exe`. It installs for your Windows account only and never asks for administrator rights.
2. Windows may say "Windows protected your PC", because the installer is not signed (a certificate costs money every year). Compare the file with `SHA256.txt` if you want to be sure, then choose **More info, Run anyway**. A managed school PC can block unsigned apps completely. Only the people who manage it can change that.
3. If Golem 2.2 was on this PC, your data moves over by itself. A locked backup is made first. The old copies stay until you say yes in **Systems, Privacy and lock**.
4. Golem asks a few questions the first time, such as which AI to use.

Golem keeps running by the clock when you close the window, so reminders arrive. Quit it from its icon there, or switch that off in **Systems, General**. It starts with Windows only if you turn that on.

## Updates

Golem looks for a new version when it starts and every 4 hours, and downloads it in the background. Then **Update ready, restart** shows at the top. Press it when it suits you. Golem closes, updates and opens again.

The repository is private, so Golem needs a key once:

1. Open **Systems, Updates** and press **Open the GitHub page**. Sign in.
2. Under **Repository access** choose **Only select repositories** and pick **golem2**.
3. Press **Generate token**, copy it, paste it in Golem and press **Save**.

The key cannot change code. For **Update Requests** it also needs **ChatGPT-Workspace** and, under **Permissions**, **Actions: Read and write**, so that Approve can start the Publish job. The link fills that in. A key you made before can be changed on GitHub with **Edit**; it stays the same key, so there is nothing to paste again. You can remove it in Golem, or delete it on GitHub, at any time.

## Update Requests: change Golem with ChatGPT

1. Open **Email, Update Requests**, type what should change, and press **Send request**. CodeBot reads the code and writes the prompt. This takes a minute or two.
2. Titan emails it to the address you set. The free ChatGPT may not notice an email by itself, so open ChatGPT and tell it to read that email, or press **Copy prompt** and paste it. Golem cannot see whether ChatGPT has started.
3. CodeBot looks for the branch every two minutes. When it stopped changing, the rules and all tests run. If something is wrong, CodeBot sends a fix prompt for the same branch, twice at most. Then it asks you.
4. At **Needs approval**, look at what changed. Points in red need a second yes. **Approve** counts for exactly that commit; when ChatGPT changes something afterwards, you are asked again. **Send back** asks for something different.
5. GitHub tests it once more, merges it and publishes it, in about 20 minutes. **Update done** means that the new version can be installed. Then **Update ready** shows at the top.

**Email to ChatGPT:** choose the inbox that sends, type the one address, and switch on **Send requests by email**. That is your permission for these emails only. ChatGPT has no address of its own, so use an inbox it can read, such as your Gmail. Changing the inbox or the address switches it off again.

**CodeBot's memory card:** lessons from changes that went wrong. They go into every prompt. CodeBot adds one by itself after a failed try, and you can add your own or remove any. A lesson only changes the prompt; the rules and your yes stay as they are.

**URC**, on the far left, is the Update Request Center: every request with the steps that are done and still to come, and the finished ones.

**Not possible here:** changes to the updater, to the jobs on GitHub, to the checks themselves, and new packages.

**Going back:** **Take back an update** on the same page publishes an older version again, from 4.11.0 on. Your data stays.

**Check the connection** shows what is missing. Once, on GitHub: the private copy ChatGPT-Workspace, ChatGPT connected to that copy and not to golem2, and a key named `WORKSHOP_KEY` in golem2 under **Settings, Secrets and variables, Actions**. That key may change ChatGPT-Workspace only (**Contents** and **Workflows**: Read and write).

## The window

The sections sit on the far left. What belongs to the open one is listed next to them.

- **Chats** shows the turning Golem ball, a moon for every open assignment (orange when it is due within a day) and the box for a new chat. On the left are **Compose**, which writes to an agent or gives a lead a project, then all your chats, **High John**, **Apollo**, **Titan** and **Chronos** to write to, **Projects** with every project, and **Creations** with everything that was made.
- **Group Chat** shows what your agents say to each other.
- **Systems** holds the settings in four groups. **Keys and sign-ins**, **Plugins** and **Usage** are together at the top.
- **Modules** holds School, Grades, Classroom, Planner, Automations and Knowledge.
- **Email** has one inbox with all your email and every message from Golem and your agents. Read, search, write, star and archive, for all accounts together or one at a time. **Update Requests** is there too.
- **Browser** opens web pages in tabs. See [The browser](#the-browser).

Research, Computer and Recruiting have no button any more. Find them with the search bar. **Systems, Look** has the colours, light and dark, **Liquid glass** (Clear, Frosted or Off), the text size and the page Golem opens on.

## The browser

**Browser**, on the far left, works like Chrome: tabs on top, one field for an address or a search, and the page below. It all stays in Golem's window. The menu on the left tucks itself away; the button with three lines brings it back.

| Keys | What happens |
| --- | --- |
| Ctrl + T, Ctrl + W | New tab, close tab |
| Ctrl + L | Go to the address field |
| Ctrl + Tab | Next tab |
| Ctrl + R | Reload |

**Choose the account to sign in with:** open **Systems, Browser**, or press the round button with a letter next to the address field.

1. Press **Add**, type the email address, and sign in on Google's page. Golem never sees your password.
2. Press an account to use it. New tabs then open with it. Tabs that are open keep the account they started with, and show its letter when more than one is in use.
3. **Sign out** clears the sign-ins and cookies of that account in this browser. **Remove** also takes it off the list.

Good to know:

- It uses the same engine as Chrome, but it is not the Chrome on your PC. Your Chrome bookmarks, passwords and sign-ins are not in it.
- Google may refuse to sign you in inside another app. Golem then shows **Open it there**, which opens the page in your usual browser. A sign-in made there does not come back to Golem's browser.
- These accounts are only for web pages. The email and calendar accounts are in **Systems, Accounts**.
- **Ask**, next to the address field, opens a chat beside the page. The **Researcher** answers with the open page in view; **Chronos** and **Apollo** are there too, and Apollo starts missions. It reads the page only when you press Send, and only the open tab. Take the tick off **Use this page** to ask without it. Mark some text first to ask only about that. The three dots hold the session history and **End session and close all tabs**. Golem notes when you used the browser, not which pages you opened.

## Agent team and projects

Your agents are in two teams with a lead each:

- **Productivity**, led by **Apollo**: school, assignments, grades, the calendar and scheduling.
- **Development**, led by **Titan**: research, writing, planning, code, and getting things done with your apps.

Press **Compose**, pick **Apollo** or **Titan** and say what you want done. The lead splits the work into tasks, hands each one to the agent of the team that suits it, and writes the result. You can also tell High John, who picks the lead.

To hear how something is going, ask High John, for example "How is my game going?" or "Did I turn in the essay?". He asks the lead and tells you the answer.

The moving picture beside a name shows who is working: a checklist for Productivity, code blocks for Development, a gold ring for High John, a clock for Chronos, an envelope for Eshu and a radar for Gid Bot. **Projects** shows what is running now, and earlier projects below. You can stop a project and continue it later. Agents ask you for the same things Golem does. Under **Agent team** you can add agents of your own.

A project is a conversation. Write in it whenever you like, also after it is finished: the team knows what it did and carries on. Start a message with @ and a name to write to one agent.

To bring another agent into a chat, press **Loop in** at the top or just say it ("loop in an operator"). The chat then becomes a project and keeps everything said so far. Private chats cannot become projects, because they are not saved.

### Group Chat

**Group Chat** on the far left shows every message between your agents: tasks, questions, results, approvals, start and stop. Each project has its own chat. Above each message stands who wrote to whom, and each agent has its own color.

- Write in the box at the bottom. Pick an agent or type @ and a name. Without a name it goes to Chronos.
- When a project is finished or cancelled, its chat is saved in the list. You can read, search and delete it. **Follow up** starts a new chat that links to it.
- **Not part of a project** holds messages that belong to none, such as those with Hermes, update requests and the Classroom.
- Private chats never appear. Showing messages costs no AI requests.

### Lockers

Press the name of an agent in the Group Chat, or **Agents** there, to open its locker. You can switch the agent off, set how far it may go in each area, close single tools, choose its AI, add instructions, or make it silent. A locker only takes away: what **Systems, Permissions** does not allow stays closed. Each change is listed at the bottom with **Undo**.

### Chronos, Eshu and Gid Bot

- **Chronos**: ask "Is it possible to ...?". It looks at your projects and at Golem's code. When the team can do it, a **Start project** button appears. Nothing starts before you press it.
- **Eshu** sends you every email from Golem and tells you when a project is done. Start a message with a name, such as "Titan: how far are you?", and it passes your words on.
- **Gid Bot** follows each project. When a test fails, the work goes back, twice at most. When a step needs your yes, Gid Bot asks in the Group Chat.

### From an idea to a project

1. In the **Group Chat**, tell **Chronos** your idea. He says if and how it is possible, and writes the starting prompt.
2. Press **Start project**, and CodeBot writes the code. Or press **Start, ChatGPT writes the code**.
3. With ChatGPT: press **Copy the prompt**, paste it into ChatGPT, copy the whole answer, and press **Paste the answer**. The project waits until then.
4. Reviewer opens the code in a closed-off test window. When it breaks, press **Copy what is wrong** and give that to ChatGPT. When it works, Gid Bot asks for your yes. Nothing is used before that.

Golem can test pages and pictures. Other code, such as Python, cannot run in Golem, and Gid Bot says so.

### Research with Chronos

Open **Productivity**, **Research notes**, and type a topic. The browser opens with Chronos beside the page. Ask, open the sources he names, and press **Save to notes** under an answer you want to keep. The notes are sorted by topic, with their sources, and are in Knowledge too.

### What High John remembers

High John can use everything Golem keeps on your PC: saved memories, chats with every agent, projects, group chats, Classroom lessons, Knowledge, school, calls and texts. Ask him the way you would ask a person: "What did I say about the robotics fair?"

- **Knowledge, High John's memory** has a switch for each kind, and a field to try what he finds.
- Items marked **Private** stay out until you switch on **Private items too**. Keys, passwords and codes never go in.
- **Memory in texts and calls** is off at first. Switched on, a small copy goes to your own Cloudflare account, so he remembers with your computer off. Tutor bot then finds your classes, your lessons and what you found hard before. Switching it off deletes the copy.
- **Supermemory** is not needed. With a key connected in the tab next to it, he also finds what it worked out about you. Its terms say 18 or older, so ask a parent first if you are not.
- What you tell him to remember by text or on a call waits in **Knowledge, Memory** for your yes.

### Text High John

You can text High John and get an answer while your computer is off.

1. In [Sendblue](https://dashboard.sendblue.com), copy your API key and API secret. On the free plan, also add your own phone as a contact and text the number once.
2. On [API Tokens](https://dash.cloudflare.com/profile/api-tokens) in a free Cloudflare account, create a token from the template **Edit Cloudflare Workers**. It is used once and not saved.
3. Open **Systems, Texting and calls, Set up**. Paste the keys and the token, and type the Sendblue number and your own phone number. Never paste a key in a chat.
4. Press **Send test**, then text back.

High John works from a copy of your schoolwork, calendar and tasks, which stays as it was while the computer is off. From there nothing can be changed. What you ask High John to save shows up in your inbox in Golem with **Add to planner**.

### Video call High John or Tutor bot

They hear you, see what your camera sees, and answer out loud. It is a private web page and not Apple's FaceTime.

1. Set it up in **Systems, Texting and calls, Set up**. For calls alone, leave the Sendblue fields and your phone number empty and paste only the Cloudflare token.
2. On your computer: open **Call** and press **High John** or **Tutor bot**. The page opens in your web browser and uses your webcam.
3. On your phone: scan the code from **Call from your phone**, or text High John "video call" and open the link. To call again without a new link, press **Keep this device signed in** and save the page as a bookmark.
4. Allow the microphone and the camera when the browser asks.

Ask High John to point at something, such as "Which cable goes here?". He puts a ring around it, and the ring follows it. When it leaves the picture the ring goes away, and it comes back with the thing.

The number above the buttons is what Gemini counted for this call so far. It goes up after each answer.

**Tutor bot's voice:** open **Systems, Texting and calls**, press **Play** to hear a voice and press its name to choose it. It counts from the next call on.

**Your calls** are on the **Call** page, with their length, tokens and words. Press one to read it or to delete it. A video call shows up there once Golem on your computer is open.

Hold a page still and press **Look closely** for small print or handwriting. Tutor bot reads the problem back first, so tell it when it read something wrong. For algebra he works each step out exactly before he says that it is right. Under **Tutor bot** on the call page, press **Math** or **French** to start with that right away.

The red sign means that the camera is on. Leaving the page ends the call. A call can last 30 minutes, and there are two hours a day. How many calls Gemini's free plan allows in a day is up to Google.

If your own texts get no answer, open Settings, Apps, Messages, Send & Receive on your iPhone and start new conversations from your phone number, not from an email address.

### Email from Golem

Everything that Golem emails you comes from Eshu, and each email says which agent it is from.

1. Open **Develop, Agents and lockers, Eshu**. Paste the AgentMail key of the account that has Eshu's inbox and press **Connect**. **Where to find it** shows how to get the key. Never paste a key in a chat.
2. Check **Inbox of Eshu**. It has to exist in AgentMail already.
3. Type your own email address, press **Save address**, and switch on **Use this inbox**.
4. Press **Send test**. It should arrive once, from Eshu, with the name of the agent you chose. If it does not, look in your spam folder.

Until this is done nothing is emailed, and everything stays in Golem.

**What Eshu emails you** has a switch for each kind. Work that is due, missing or not turned in, questions that need your yes, and finished projects are on. Grades, new assignments and calendar changes are off. An email waits a few minutes, and what you saw in Golem by then is not sent. There are at most 8 of these a day, and none while you sleep.

You can answer an email from Eshu, or write to that inbox. Start with a name, such as "Writer: how far are you?". Words in such an email never approve anything.

### Writing to Chronos, and approving by email

1. Set up Eshu first, because every answer comes from there. In AgentMail, check that chronos-t@agentmail.to and gidbot@agentmail.to exist, in Eshu's account or in the one from **Systems, Accounts**. Golem never makes them. Then press Refresh in **Systems, Accounts**.
2. Open the lockers of Chronos and Gid Bot and switch on **Use this inbox**.
3. In Gid Bot's locker set a password of at least 12 characters. Use one that you use nowhere else, and never type it in a chat.
4. To allow something, answer Gid Bot's email with **yes** and the password on the same line. To refuse, answer only **no**.

Golem checks the sender, the question, the time and the password, and each answer counts once. After five wrong passwords this switches itself off. The copy of your answer stays in your own Sent folder, so delete it there if other people use that mailbox. Security, permissions, keys and deleting for good are not allowed by email unless you switch them on.

**May approve tested steps alone** is off. When on, Gid Bot may say yes by itself to six kinds of changes to your own lists: adding or changing a task, adding or ticking off an assignment, logging training, and adding a tournament. Each one is tried and undone on a copy first, and you can undo it.

### Shared memory and Anansi

The shared memory of Chronos and Gid Bot is off. Its switch is in Chronos' locker, with the expected use of your free Supermemory credit. It holds the Group Chat without keys and passwords.

After each project Chronos writes a short briefing for Anansi. Golem cannot reach Anansi yet, so you find it as a note in **Knowledge**.

### Which AI your projects use

Projects use a stronger AI than your normal chats. So do chats in which you ask Golem to make a page, game, tool or picture.

- **AI for all projects**, on the Projects page, sets it for all of them. **Best free one** picks the strongest free model your key can use.
- The button at the top of a project (**AI**) sets another one for that project only.
- To use OpenRouter: pick it, press **Get a key**, paste the key there and press **Use this**. Only `openrouter/free` and models that end in ":free" cost nothing.
- The strongest free models allow about 20 requests a day, OpenRouter's free ones about 50. One project can use a good part of that. Then Golem carries on with its own AI and says so under the answer.
- Switch it off under **Systems, AI provider, Creation boost**.

## Golem's habits

Golem and its agents come with 26 habits: how to plan, code, find bugs, test, check facts, research and write. The one that fits your request goes along by itself. Each update brings the newest ones.

- See or read them: **Plugins**, **Installed**, **Golem's habits**. There you can also switch them off, or copy and change them.
- Start one yourself: type **/** in a chat.
- With Supermemory connected, a copy is kept there. Switch that off in **Knowledge**, **Supermemory**.
- They are instructions, not training. The AI you picked stays the same AI, so hard jobs still depend on it.

## Classroom

Teach one of your agents something it should do better. Open **Modules**, **Classroom**, pick an agent and type a topic.

- The Teacher explains, asks one question, and checks the answer. If it is wrong, the agent tries once more. Type at any time, and what you write counts in the next step. The square stops the lesson, and **Try again** carries on.
- **Teacher** on the right shows which AI teaches. Claude is picked from the start, but it needs its own paid key; until then Golem's own AI teaches. Press **Set up** or **Change** to pick another one. Gemini, Groq and OpenRouter have free plans. ChatGPT, Grok and DeepSeek need prepaid credit.
- The AI model itself does not change. Golem keeps the rule from each lesson and gives it to that agent in its chats and projects. Other agents do not get it.
- On the right you can change a lesson, switch it off or delete it. Lessons that were not understood are kept for practice and never used.
- When you paste text or a link, the lesson waits for your yes, because that text could hold hidden instructions.
- **Prove it** asks ten new questions without the lesson and then with it. It uses about 22 AI requests, so a free AI plan can take several minutes. One point more or less means nothing.

## Creations

Ask for something you want to keep: "make me a page that quizzes me on Spanish verbs", "write a packing list for Sandstorm", "write a Lua script for a stamina bar", "draw the field with our ride". It opens next to the chat.

- **Preview** shows it working, **Code** shows what it is made of.
- **Ask for a change** puts you in the message box. To change the text yourself: the three dots, **Change it myself**.
- The arrows at the bottom go through the versions. **Use this version** brings an older one back.
- **Creations** in the Chats menu holds all of them, from every chat and project.

Golem tests a new page: it opens it out of sight, runs up to ten checks made from your request, tries a phone width, and fixes what fails. Open **What Golem checked** in the chat to see each one. Trust that list more than what the agent says about its own tests. The checks are written by the AI too, so a wrong check can happen.

Is it still not right? Let Claude fix it:

1. Press **Fix with Claude** under its card in the chat, or at the bottom when it is open. Say what is wrong, press **Copy for Claude** and paste it into a chat with Claude.
2. Copy Claude's whole answer, the code and the explanation, and paste it into the same window. Press **Save the fix**. From the Creations page, **Paste a fix** does the same and finds the creation by itself.
3. Golem saves it as a new version and writes notes on what was wrong. Notes that fit go along with later projects and creations. **Notes** on the Creations page shows them, and you can delete each one. The AI model itself does not change.

A page made here has no internet, so it cannot load outside pictures, maps or scripts. Golem keeps what you type into it, up to 200 KB for each page, if the page saves it. To start fresh: the three dots, **Clear what is saved in it**. A downloaded copy in your browser has its own memory. React components and Mermaid diagrams, which Claude can show, are kept as code but not shown as a preview.

## Hermes

If you run Hermes Agent, open **Systems**, **Accounts**, **Connect Hermes** and follow the three steps there. After that Hermes is one of your agents: write to it, loop it in, or tell Golem to ask it something. Golem shows you each prompt before it sends it, unless you switch that off. When Hermes wants to run something, you get the question in the chat.

## Usage

**Systems, Usage** has a card for each key. A card shows how much was used, where the requests came from (the Golem chat, each agent by name, projects, Research, Classroom and so on) and the limit.

- **Limits:** a bar for each model or kind of use. "About" means the number comes from other websites, because Google does not publish it. When Google or Groq names the real number, Golem uses that one. OpenRouter tells Golem how many free requests are left today. Claude, ChatGPT, Grok and DeepSeek have no free limit: you pay for what you use.
- **Athena (Nana):** your screen assistant keeps its own count on this PC, and Golem reads it. Golem does not open Athena's settings or keys. Athena does not note which part of it made a request, so the card is split by AI.
- **Gemini for Golem:** counted by Golem. Google does not let apps look this up with a key, so the official number is on [Google's page](https://aistudio.google.com/usage).
- **Gemini for Crew:** Golem can only check that the key works, for the same reason. The button opens Google's page.
- **Tavily:** credits used and left, from Tavily itself.
- **Steel:** browser hours this month, added up from your sessions. What is left of your credit is only on Steel's own page.

| Keys | What happens |
| --- | --- |
| Ctrl + Shift + G | Show or hide Golem, from any app |
| Ctrl + Shift + Space | Talk to Golem |
| Ctrl + Alt + S | Stop everything Golem is doing on the computer |
| Ctrl + K | Find a page, chat or setting |
| Ctrl + Shift + L | Lock Golem with your PIN. After unlocking, a short asteroid shower plays. Its switch is in Systems, with the colours and text |

**Search:** click the bar at the top or press Ctrl+K. It finds settings, tools, plugins, tabs, chats and Windows' own settings pages.

## Choose an AI

**Systems, AI provider.** Keys are locked with Windows and never shown again.

- **Google Gemini** has a free tier and can also listen to your voice. Google's terms say you must be 18 or older to use the API, and text sent on the free tier may be read by people at Google and used to improve its products. Decide this with a parent.
- **Anthropic, OpenAI, OpenRouter** cost money per use and have their own age rules.
- **Ollama** runs on your PC and sends nothing out. It needs a model on the PC and is slow without a graphics card.

Without an AI, the lists, planner, reminders, Canvas link, email and phone sync still work. Chat, research summaries and drafts do not.

## What Golem may do

**Systems, Permissions** has one level per area. Everything starts at "read" or lower.

- Changes to your own lists can be undone from the message or the activity log.
- Sending an email, removing an event and anything else that cannot be taken back always asks, and shows exactly what will happen. No setting turns that off.
- After Golem has read outside text, such as a web page or an email, it asks before any change.
- **Pause Golem** stops all of it at once.
- The **Activity log** shows what happened, when and why.

## Connect Google and your email

You do every sign-in yourself, on Google's own page. Never give Golem, or anyone helping you, your password or a code.

1. In Golem open **Plugins** and press **Connect** at Google Calendar, Gmail or Google Drive. For Calendar, choose **Sign in with Google**, or see below for the ways without a sign-in.
2. The first time, Golem shows **Set up Google once**. Press **Open the page** and sign in there with the Google account you want Golem to use.
3. Follow that page. It makes a free project, switches on what Golem needs and makes a "client" of the type **Desktop app**. Call it Golem.
4. Copy the **Client ID** and the **Client secret** into the two boxes in Golem and press **Save**.
5. Tick what Golem may see, press **Open Google**, and allow it in your browser.
6. For the Email section, do this for each of your accounts in **Systems, Accounts, My own account**. Leave **Labels and read marks** ticked, or Golem cannot star, archive or mark email as read.

Good to know: the details work for the account that made them. For a second account, such as a mailbox of Golem's own, go to **Systems, Accounts**, press **Replace** and repeat the steps signed in to that account. The first one keeps working. A school account may not allow this; the school decides. If Google's one-page setup does not open for you, the longer way still works: make a project in the [Google Cloud console](https://console.cloud.google.com/), switch on the [Gmail API](https://console.cloud.google.com/apis/library/gmail.googleapis.com) and the [Calendar API](https://console.cloud.google.com/apis/library/calendar-json.googleapis.com), choose **External** in [Google Auth Platform](https://console.cloud.google.com/auth/overview) and add your address as a test user, then make a **Desktop app** client under [Clients](https://console.cloud.google.com/auth/clients). Made that way, Google ends each sign-in after 7 days.

Google has no permission for drafts alone: "Save drafts" also covers sending, but Golem asks you every time before anything is sent.

### Google Calendar without a sign-in

Golem can only read calendars this way. **Plugins, Google Calendar, Connect**, or **Systems, Accounts**.

- **Your own private calendars: the secret link.** On a computer, open [Google Calendar's settings](https://calendar.google.com/calendar/u/0/r/settings), choose the calendar on the left, scroll to **Integrate calendar** and copy **Secret address in iCal format**. Paste it in Golem. Do this once for each calendar. Anyone with the link can read the calendar; **Reset** next to it in Google makes the old link useless. School and work accounts may hide it.
- **Public calendars: an API key.** Google only opens public calendars to a key. Switch on the [Google Calendar API](https://console.cloud.google.com/apis/library/calendar-json.googleapis.com), make an API key under [Credentials](https://console.cloud.google.com/apis/credentials), limit it to the Google Calendar API, and paste it in Golem. Then add the calendar's ID. Do not make a private calendar public just for this: everybody could then read it.

## Connect AgentMail

AgentMail gives an assistant its own email address, like `golem@agentmail.to`.

1. Open <https://console.agentmail.to> and sign in.
2. Choose **API Keys** on the left, then **Create New API Key**. Call it Golem.
3. Copy the key straight away. AgentMail shows it only once. It starts with `am_`.
4. In Golem open **Systems**, **Accounts**, press **Connect AgentMail**, paste the key and press **Connect**.

Your inboxes are now in **Email** on the left, and new email is in the one inbox with all the rest. A key made for one inbox opens only that inbox. Never paste a key in a chat.

- **Manage AgentMail** in the Email list: new inbox, name, signature, who can write to it, switch off, delete. Deleting an inbox also deletes its email in AgentMail, so you type its address first.
- **Send later:** write an email from an AgentMail inbox, press **Send**, then **Send later**. AgentMail sends it, also when your PC is off. To stop it, delete it under **Drafts**.
- Domains, forwarding rules, smart labels, webhooks and your plan stay on AgentMail's own website.

## Connect Supermemory

Supermemory gives Golem a memory that learns. It keeps Golem's memory and knowledge, works out lasting facts about you, and finds the right ones for each answer.

1. Make an API key at <https://console.supermemory.ai>.
2. In Golem open **Modules**, **Knowledge**, **Supermemory** and press **Connect Supermemory**. You can also use **Systems**, **Keys and sign-ins**.
3. Choose what goes there, paste the key and press **Connect**.

What leaves your PC, if switched on: your memories, everything in Knowledge that is not marked Private, and what you type in chats. What stays: private chats and items, Golem's answers, long pasted texts, email, calendar, grades, tasks, passwords and keys. Your question is also sent, to find what fits it.

- Your PC keeps the full copy. If Supermemory is down or this month's free credit is used up, Golem uses that copy.
- **What it knows about you** shows what it worked out. Forget what is wrong. Golem treats these facts as not confirmed.
- Delete or change something in Golem and it is deleted or changed there too.
- On a new PC, connect with the same account and press **Bring back**.
- Supermemory's terms ask for an age of 18 or older. Ask a parent if you are not.

## Plugins

A plugin is one package with **skills** (instructions Golem follows), **commands** (skills you start by hand) and **connections** (apps you sign in to). It is the same format Claude uses. Claude's own sign-ins cannot be copied, so you sign in once per app in Golem.

**Connect an app.** Open **Plugins, Discover** and press **Connect**. Your browser opens that app's own page. Sign in, allow Golem, and ask in a chat, for example "What is on my Notion list?"

**Install a plugin.** Press **Upload plugin** and choose a `.zip`, `.plugin`, `.skill` or `SKILL.md` file. Or open one of the libraries under **Discover**, or add a public GitHub library of your own. Golem shows what is inside first. After installing, press **Sign in** next to each connection.

**Make a plugin.** Press **Create plugin**, say what it should do and press **Write it for me**, or fill it in yourself. **Save as file** gives you a copy to keep or share. Sign-ins are never in it. To change a plugin somebody else made, press **Copy and change**.

**Use it.** Just ask, and Golem opens the skill that fits. Or type **/** in a chat and pick one.

- Tools that only read are allowed. Tools that change something ask you every time, and you see exactly what will happen. Open a plugin to change this for each tool, switch it off or remove it.
- Golem does not run programs that come with a plugin: hooks, local servers and scripts. It tells you when a plugin has them.
- Only install plugins from people you trust. After reading somebody else's skill, Golem asks before it changes anything.
- **Public list** and **Add by address** reach any remote MCP service. Nobody has checked those, so every tool asks first.
- GitHub needs a key you make there. Golem links to the page. Never paste a key in a chat.
- What a plugin answers is read by your AI provider, like the rest of the chat.
- Slack, Zoom, Dropbox, Box, Figma, Gamma, Calendly and Asana only let in apps they have approved, so Golem cannot connect to them.
- **Google** needs a short setup the first time, because Google only lets checked apps offer a one-press sign-in. For Calendar you can choose **Through Zapier** instead: only sign-ins, but your events pass through Zapier.

## Connect Canvas

- **Calendar link (works at most schools):** in Canvas open Calendar, press **Calendar Feed**, copy the link, and paste it in **Systems, Accounts, Canvas**. Golem then knows assignments and due dates.
- **Canvas emails:** if your Canvas emails arrive in a mailbox that is connected, Golem reads new, changed and graded assignments from them.
- **Access token:** only if your school allows it (Canvas, Account, Settings, New access token). Many schools have switched this off. It is the only way for Golem to see what you turned in. Canvas ends a student's token after about 30 days; Golem tells you a few days before. You can keep the calendar link next to it.

Golem only reads. It cannot hand in work, post or message a teacher.

## Is it turned in?

- 90 minutes before your quiet hours Golem looks at everything due that night or before 10 AM. One hour before something is due it looks again. It only speaks when something is missing.
- **With an access token** it reads Canvas right before it speaks. Work you ticked off is checked too.
- **Without one** it asks you. Press **Turned in** or **Not yet**. After Not yet it asks once more.
- "I could not check" means that Canvas did not answer. Look in Canvas yourself then.
- Work on paper is left out. Work that goes through another site is asked about, because Canvas may not know.
- Golem has to be running. **School** offers to start it with Windows.
- For work due before school ends it may speak during school. It never speaks in your sleep hours.

## How far are you?

1. Open **School** and press **Rubric** or **Progress** next to an assignment. Pick **Not started**, **Started**, **Half done**, **Almost done** or **Finished**. You can also tell Golem "I'm half done with my essay".
2. Press **Set targets** to say how far you want to be by when. Golem suggests days, and asks you at each one unless you are already there.
3. Do you write in Google Docs? Connect **Google Docs** in **Plugins** with **Read files**, then link the document here. Golem reads how long it is, without AI. Some school accounts do not allow this.
4. **Let GradeBot check it before it is due** is off. With it on, the document goes to your AI right before the due time, and you hear which part of the rubric is missing.

In the evening before and one hour before, Golem looks whether it is turned in. When it is not, you hear where it stands: not finished, which parts are not there yet, or ready to turn in. It never turns anything in.

## Check your work against the rubric

1. Open **School** and press **Rubric** next to an assignment. With a Canvas access token, RubricChaser has kept the rubric since your teacher posted it.
2. No rubric there? Press **Paste the rubric** and copy it from the handout or document, one part on each line.
3. Paste your work, or press **File or photo** for Word, PDF, text or up to four photos. From a Google Doc, select everything, copy it and paste it.
4. Press **Check it**. GradeBot goes through the rubric line by line and says **Meets**, **Not yet** or **Cannot tell**, with a reason and a hint.
5. Fix something and press **Check again**.

**While you work:** in the **Browser** tab, open your draft, press **Ask** and pick **GradeBot**. Golem guesses the assignment; pick another one if it is wrong. Press **Grade this**. It looks at what you selected, or else your whole Google Doc or the text in the editor. If Google does not let it have the document, it gets a picture of what shows, so scroll to the part you want checked. A rubric on a page becomes the rubric when you select it and press **Use what I selected as the rubric**.

GradeBot never names a grade and never writes the work for you. It can be wrong, and your teacher decides. Try it once on something that is already graded, to see how close it comes. In its locker you can give it a stronger AI.

## Computer

Open **Computer**, say what you want, and read the plan. Nothing is looked at or clicked before you press **Start**. A bar and a frame show when Golem is working. It stops when you press Stop, press Ctrl + Alt + S, or move the mouse yourself. Golem refuses terminals, password managers and Windows security windows. Pictures of the screen go to your chosen AI while a session runs, and are not saved.

## Voice

Hold Ctrl + Shift + Space, or press the microphone. The light is on whenever the microphone is. "Hey Golem" is experimental and off.

## Automations

Pick a ready-made one or build your own from blocks. **Test** runs it with sample data and changes nothing. A new automation stays off until you switch it on. Every run is kept with what came in and what came out.

## Phone

**Systems, Phone.** It is off until you switch it on.

1. Switch on **Phone access** and choose **Your own relay**.
2. Make a free [Cloudflare account](https://dash.cloudflare.com/sign-up). No card is needed.
3. On [API Tokens](https://dash.cloudflare.com/profile/api-tokens) create a token from the template **Edit Cloudflare Workers**, and paste it into Golem. It is used once and not saved. You can delete it afterwards.
4. Press **Connect a phone** and scan the picture. On an iPhone, first tap **Share, Add to Home Screen**, open Golem from there, and type the code.
5. Check that both screens show the same number and press **Allow**. Tick what this phone may see.
6. In the phone app open **Settings** and switch on alerts.

It needs iOS 16.4 or newer, or a current Chrome on Android. The PC has to be on with Golem running. When it is not, the phone shows its last copy and sends your changes later. Lost the phone? Press **Disconnect** on the PC. It stops at once.

"Home Wi-Fi only" needs no account. It works only at home, has no alerts, and Windows Firewall will probably block it on a PC without administrator rights.

## Backups

- Golem makes a locked backup every day and before big changes. These open only on this PC, in your Windows account.
- **Systems, Backups, Export** makes a file with your own passphrase that opens anywhere. Do this now and then and keep it on a USB stick. If Windows is reinstalled, this file is the only way back. Nobody can recover a forgotten passphrase.
- Backups never hold account sign-ins, API keys or phone keys. You add those again.

## When something is wrong

| What you see | What to do |
| --- | --- |
| "Golem cannot unlock its data" | Your Windows account changed. Choose "Put it aside and start fresh", then restore an exported backup. Nothing is deleted. |
| Google says "Access blocked: Golem has not completed the Google verification process" | Your Google project is in testing mode. Open its [Audience page](https://console.cloud.google.com/auth/audience), press **Add users** under **Test users** and add the address you sign in with. Then connect again. |
| A Google account or plugin says "Sign in again" | Press it and sign in. If Google does this every week, press **Replace** under Google app details in Systems, Accounts and make new ones. |
| The phone says it is not connected | Check that the PC is awake and Golem is open. |
| You want Golem 2.2 back | See [CHANGELOG.md](CHANGELOG.md#going-back). |
| You want Golem gone | Windows Settings, Apps, Golem, Uninstall. Your data stays in `%APPDATA%\golem-desktop`. Delete that folder to remove it too. |

## When Golem speaks up

Golem stays quiet unless something matters. Each piece of news gets a score from plain rules on your PC: how much it matters, how soon, whether it is new, and whether you can do something about it. The AI has no say in that.

- **Morning briefing** at 6:00, or 5:55 when your calendar starts with shooting: the top thing, what needs you, today, and what changed. Press the thumb for useful, the bell for noise, the tick when it is settled.
- **Check-ins** at 3:30, 6:00 and 8:00 PM on school days. One message at most, usually none.
- **Quiet times**: 9 PM to 6 AM, school, and the times you add yourself, such as a weekly training. Change them in **Systems**, **Quiet times and alerts**. Four messages a day is the limit.
- **Conflicts**: things that overlap, too little time to get there, work due right after a late game, three things due on one day.
- **Open loops**: tell Golem what you will do. If nothing happens it asks once: push it or drop it.
- **Watches**: "tell me when my essay is graded". Golem tells you once and stops.

**Automations**, **What it noticed** shows what is waiting and why Golem did or did not speak up.
