# Change log

## 6.4.7

New
- Tutor bot checks algebra exactly, on calls and in Golem: steps, answers, equations, inequalities and two equations with two letters. Code works it out, not the AI's guess.
- On the call page, Tutor bot can start right away with math or with French.
- A two-second asteroid shower after unlocking Golem with the PIN, with its own switch and a See it button in Systems.

Changed
- Tutor bot says when he worked something out himself and may be wrong. Before, he sounded equally sure about everything.
- In language practice he helps with two or three words when the owner is stuck, and names the new words worth keeping at the end.
- The version goes from 5.18.0 to 6.4.7, the number the owner chose for the last update of the plan.

## 5.18.0

New
- When Chronos offers a project that needs code, the owner chooses who writes it: CodeBot, or ChatGPT.
- With ChatGPT, CodeBot writes the complete prompt. The owner copies it, pastes the answer back, and the project waits until then.
- Pasted code is tested before it is used: Reviewer opens it in the closed-off test window, then Gid Bot asks for a yes. Code that does not work comes with a text that says what is wrong, ready to copy.
- Research notes under Productivity: start a topic with Chronos, who opens beside the page in the browser, and keep answers with Save to notes. Each note has its sources.
- Chronos can offer to research something together in the Group Chat.
- The agents can look at the research notes.

Changed
- CodeBot writes the code of projects. Before, it only looked after changes to Golem itself.
- Chronos writes the starting prompt that Titan gets word for word.

## 5.17.0

New
- GradeBot sits beside the page in the Browser tab. Press Ask, then GradeBot, then Grade this, and it checks the work that is open there against the rubric, line by line.
- Golem guesses which assignment the page belongs to, from the Canvas address, a linked Google Doc or the title. The owner can pick another one.
- For a Google Doc it takes the document as plain text, the way File, Download does, with the sign-in of that tab. When that is not allowed it takes a picture of what shows.
- A rubric on a page can be selected and kept with one button.

## 5.16.0

New
- Every open assignment has How far are you? with five steps, on its page under School.
- Targets: how far an assignment should be by when. Golem suggests days, spread out until it is due, and asks at each one. It stays silent when the work is already there, in quiet times and once the work is turned in.
- A Google Doc can be linked to an assignment. Golem reads how long it is, without AI, and compares it with the length the teacher asks for.
- A switch per assignment lets GradeBot check that document by itself right before it is due. It is off until the owner switches it on.
- A Finished button next to Turned in and Not yet, in Golem, in the notification and on the phone.
- The agents can look at progress and note it, for example after "I'm half done with my essay".

Changed
- The turned-in check now says more about work that is missing: not finished yet, which parts of the rubric are not there, finished but not turned in, or ready to turn in. Before, it only said that it was not turned in.
- These messages carry the name of the agent they are from, in the emails from Eshu too.
- A new assignment opens its own page.

## 5.15.0

New
- RubricChaser keeps the rubric and the instructions of every assignment on this PC as soon as the teacher posts it in Canvas, without AI. It tells the owner when a rubric changes later.
- Every assignment has a page of its own under School: the rubric, what the teacher asks for, and Check my work.
- GradeBot checks text, a file (Word, PDF, text) or up to four photos against the rubric, line by line: Meets, Not yet or Cannot tell, with a reason, the words it looked at and one hint. It never names a grade or points.
- Lengths such as 500 to 700 words are counted by code.
- A rubric that is only on paper can be pasted as lines or as a table.
- The agents can read the rubric with Look at a rubric.

Changed
- GradeBot and RubricChaser know how to work with kept rubrics. Before, they only had general instructions.

## 5.14.0

New
- High John remembers everything Golem picks up: saved memories, facts waiting for review, chats with every agent, projects, group chats, Classroom lessons, Knowledge, school and lists, calls and texts. Each question gets at most four short pieces that fit, only in the owner's own words. With Look back he searches all of it.
- Knowledge has a tab High John's memory: a switch and a count for each kind, a switch for private items (off), and a field to try it.
- Memory in texts and calls, off until the owner switches it on. High John looks things up there too, and Tutor bot finds classes, lessons and what was hard before. It works without Supermemory; with it, a second switch lets the helper ask there.
- A fact told to High John or Tutor bot by text or on a call waits for the same review as one from a chat.
- Supermemory can learn from texts and calls too. Off until switched on.

Changed
- The helper online is version 4. Press Set up again, with a Cloudflare token, to use memory in texts and calls.

## 5.13.0

New
- The Researcher answers in the Browser tab's side chat, with the open page as context. Chronos and Apollo are there too. The page is read only when you press Send, only the open tab, and Use this page switches it off.
- High John can point on a video call: he puts a ring with a label around a thing in the camera picture, and the ring follows it. Finding the thing takes one question to Gemini. Following it happens on your own device.
- Your calls: the Call page lists every voice and video call with its length, its tokens and what was said. A press opens it, and each one can be deleted.
- A live token counter during a video call and during a voice call in Golem.
- Tutor bot has a calm male voice, Schedar. Systems, Texting and calls has all 16 male voices of Gemini, each with a sample in English and French.

Changed
- The helper online is version 3. Press Set up again, with a Cloudflare token, to get the ring, the voice and the counter on a call.
- During a voice call a bar shows who you talk to, the time, the tokens and End call.

Fixed
- The End call button of a voice call was never on the screen.

## 5.12.0

New
- Each team and each of the staff has its own loading animation: a checklist that ticks itself for Productivity, blocks of code that stack up for Development, a gold ring for High John, a clock for Chronos, a hopping envelope for Eshu and a radar for Gid Bot. They show in chats, projects, the team page, the Group Chat, Missions, the Classroom and update requests.

Changed
- With Reduce motion on, the loading animations stand still as a finished picture. Before, they only ran very fast.

## 5.11.0

New
- Two departments with a lead each. Apollo leads Productivity: Assignment bot, Calendar bot, GradeBot, RubricChaser, Progress report bot and Tutor bot. Titan, who is new, leads Development: Researcher, Writer, Planner, Operator, Reviewer and CodeBot. Chronos, Eshu and Gid Bot are the staff.
- A project belongs to one lead, who plans it with the own team. High John picks the lead when he starts one, a project offered by Chronos goes to Titan, and under New project the owner chooses.
- High John can ask Apollo or Titan something and answers with what they say. The lead only looks things up for it. The question and the answer are in the Group Chat.
- High John can search the group chats of every project, on this PC.
- The team page shows every agent again, by team. The side menus of Productivity and Develop and the lockers do too.

Changed
- Study coach is now Tutor bot, with its lockers and lessons. Apollo keeps everything from the Orchestrator. The old names still work after an @ and in an email to Eshu.
- Projects from before keep Apollo as their lead and may still use everybody.
- Update requests go through Titan.

Fixed
- When Golem was ended at the moment Windows still held a data file, the newest change could be lost. It was saved next to the old file, and Golem now takes it from there.

## 5.10.0

New
- Video calls with High John or Tutor bot. They hear the owner, get one picture a second from the camera, and answer out loud, through Gemini Live. The call runs in the same helper as the texts, so it works while the PC is off.
- A private call page, opened with a link that works once and for ten minutes. Golem opens it in the PC's web browser, shows a code for the phone, or High John sends it when asked by text. A device can stay signed in for 90 days, and Golem can sign it out at any time.
- The page shows in red when the camera is on. Mute, camera off, turn camera, and Look closely for one sharp picture. Leaving the page ends the call.
- Tutor bot reads a problem back before it helps, goes one step at a time, does not hand over graded work, and practices languages out loud.
- The call goes on when the phone changes its connection, and when Google ends a connection after ten minutes.
- 30 minutes a call and two hours a day at most. Golem shows the minutes and what they would cost on Google's paid plan.
- Video calls can be set up without Sendblue.

Changed
- Systems, Texting is now Systems, Texting and calls. Whoever set up texting in 5.9 presses Set up again once to get the calls.
- What the owner asked High John to save now says "You asked High John".

## 5.9.0

New
- Text High John, and get an answer while the PC is off. The answers come from a small helper in the owner's own free Cloudflare account, through the owner's Sendblue number and Gemini key. It is set up in Systems, Texting.
- Only the owner's own phone gets an answer. The helper checks that each text really came from Sendblue, and answers each one once.
- Golem gives the helper a copy of the schoolwork, the calendar and the tasks. Each of the three has a switch. Grades, email, notes, files and memories never go there.
- What the owner wants saved by text waits until Golem is open, and is offered in the inbox with a button.
- "Text me ..." works in the chat. It goes only to the owner's own phone, 20 a day at most.
- The conversation can be read in Golem. Stopping deletes the helper and its copy.

## 5.8.0

New
- Eshu is the one sender. Every email from Golem to the owner comes from Eshu's inbox, with the name of the agent in the subject and in the first line. Golem sets the name itself, so no agent can write as another one.
- Eshu's inbox can be in an AgentMail account of its own, with its own key. The key is entered in Eshu's locker, checked, and kept in the vault. That account does not show up in Email and no other agent can open it. Which inbox is Eshu's is a setting.
- Eshu emails what the owner would act on: work that is due, missing or not turned in, questions that need a yes, and finished projects. Grades, new assignments and calendar changes are off at first. Each kind has a switch.
- Such an email waits a few minutes. What was seen or answered in Golem by then is not sent, several things come as one email, nothing goes out during sleep, and there are at most 8 a day.
- "Send a test" in Eshu's locker, from any agent. "Send a test from GradeBot" works in the chat too.
- Agents can hand Eshu a short message for the owner when the owner asks for one. It goes only to the owner's own address, 10 a day at most. When text from outside played a part, it says so and its links are taken out.

Changed
- The inboxes of Chronos and Gid Bot only receive. Their answers come from Eshu.
- Without an inbox of its own, Gid Bot's questions still come by email, and they are answered in Golem.
- An answer with a password that lands in Eshu's inbox is not read by any agent and is deleted.
- Golem no longer reminds the owner of inboxes that were never switched on.

## 5.7.0

New
- Turned-in check. In the evening, 90 minutes before the quiet hours, and one hour before work is due, Golem reads Canvas again and says what is not turned in. It also catches work that was ticked off but never handed in. It never hands anything in.
- When Canvas does not answer, Golem tries again for ten minutes and then says that it could not look. It never calls that "not turned in".
- Without an access token it asks "Did you turn in this?", with Turned in and Not yet, in the inbox, on School and on the phone.
- School shows for each assignment whether it is turned in, graded, excused, on paper or still open, and who says so.
- A log of every assignment: what was known, since when and from whom.
- The end of the Canvas token is known or guessed, and Golem says so four days before. A token can be added or replaced while the calendar link stays. When a token has ended, due dates still come from the link.
- School offers to start Golem with Windows, because the check only works while Golem runs.

Changed
- New assignments and grades come at the next good moment instead of with the next briefing.
- Work due before school ends may interrupt school time. Sleep is never interrupted.
- A weekly training time stood in the program itself. It is now a setting on the PC. Golem carries it over from the owner's calendar, or asks to add it once.

Fixed
- Work that a teacher marked missing with a zero counted as done.
- Work with the same title every week could show the date and state of another week.
- When Canvas refused one class, its assignments disappeared from the list until the next look.
- Going from the calendar link to a token announced every due date as changed.

## 5.6.0

New
- The browser is a section of Golem's own window, laid out like Chrome: tabs with the picture of the website, back, forward, reload, one field for addresses and searches, and the keys Ctrl+T, Ctrl+W, Ctrl+L, Ctrl+R and Ctrl+Tab. The menu on the left tucks itself away while it is open.
- Browser accounts, in Systems, Browser and next to the address bar. Each one has its own sign-ins. Add, rename, sign out, remove. With an email address, Google's sign-in page fills it in. The first account keeps the sign-ins of 5.5.
- When Google refuses a sign-in inside Golem, a button opens the same page in the usual browser. Golem does not pretend to be another browser.
- A page that cannot be opened says why. Before, it stayed white.

Changed
- Apollo sits next to the page and opens with a button. The session history has a page of its own.
- While a menu or question of Golem lies over a web page, a still picture of the page is shown. Messages go to the top bar.
- The lock hides web pages and turns their sound off.

Fixed
- The browser window of 5.5.1 could not talk to Golem, because only the main window may. Its address bar, tabs and Apollo did nothing.

## 5.5.1

Apollo productivity team, voice-call and local camera-preview view, isolated in-app browser and session history, approximate chat token and app/agent time tracking, and an Anansi launcher with a shared Supermemory navigation/tool guide. Calendar/Canvas monitoring, proactive scheduling, and remote camera transmission are not part of this release.

## 5.0.0

New
- Lockers: one for each agent, opened with its name in the Group Chat. On or off, how far it may go in each area, single tools, its AI, extra instructions, silent, memory. A locker can only take away from Golem's own permissions. Only the window can change one, every change is in the activity log and can be undone.
- Chronos, an agent that knows the projects and the code of Golem. It says what is possible and shows a "Start project" button. Only the owner's press starts a project.
- Shared memory of Chronos and Gid Bot in Supermemory, off at first. A script sends the Group Chat in batches, without keys, passwords and sign-in codes. Golem stops at 2 dollars of the free monthly credit.
- Eshu, the messenger, made of scripts and fixed texts. It says when a project is done and passes messages on.
- Gid Bot, the watchman, made of fixed code. It follows each project, reads the real test results, sends failed work back twice at most, and asks the owner for every yes a project needs, in the Group Chat and by email.
- Approving by email with a password. Only a salted hash is kept, in the vault. The answer is deleted from Gid Bot's inbox for good.
- A switch that lets Gid Bot approve alone, off at first. It covers six kinds of changes to the owner's own lists, which are tried and undone on a copy first.
- Inboxes for Gid Bot, Eshu and Chronos at AgentMail. They write only to the owner's own address and are off at first.
- A briefing for Anansi after each project. Anansi has no way in yet, so it is saved as a note and shown as not delivered.
- Undo buttons in the activity log.

Changed
- A project is done only when the tests of what it made passed. Before, a failed test did not stop it.
- Email with Gid Bot is not listed, opened, searched or kept by Golem, also not the copy in the owner's Sent folder.
- Questions of a project stay open for 24 hours, or what the owner sets.

Fixed
- The Group Chat could stop a little above the newest message and then no longer follow new ones.

## 4.13.0

New
- Group Chat, on the left rail: one chat for each project with every message between the agents, the owner and outside agents such as Hermes. The code writes it when it happens, so it costs no AI call. One fixed color per agent, with the names always shown.
- Writing to any agent in it by name or @name. A chat before a project becomes the chat of that project.
- Finished and cancelled projects are saved there, can be read, searched, deleted and followed up in a new chat.
- A project can be cancelled.
- Contains everything of 4.12.0, which was not published by itself.

Fixed
- A prompt to Hermes that was stopped while it was still being handed over went on running in Hermes.

## 4.12.0

New
- CodeBot's memory card: seven starter lessons, lessons CodeBot learns after a failed try, and the owner's own. They go into its planning, every prompt and every fix prompt, and into Supermemory with the code map. A learned lesson that would loosen a check, names a web address or repeats another one is not taken. A lesson the owner removed does not come back.
- URC, the Update Request Center, on the left rail.
- After a failed try CodeBot reads the failing lines of the tests and the change, and writes the likely cause into the fix prompt.

Fixed
- The prompt said never to change a test, also when the request itself makes an old test wrong. ChatGPT then hid what was asked for. The prompt now names the exact value that may change.
- Fix prompts listed tests that had passed at the second try, and notes of the test machine.
- A syntax error or a missing import in the window was found only by the tests on Windows. A quick test finds it now.
- A new branch without a commit could count as a failed try.
- A test of the whole app that failed after its window had closed showed a wrong error.

Changed
- CodeBot sees what the tests of the whole app are called, and reads up to five of them before it writes a prompt.
- The Publish menu on GitHub starts with "Publish main as it is".

## 4.11.0

New
- Update Requests, a tab under Email: a request becomes a prompt for ChatGPT, which changes the code on a branch of a separate private copy (ChatGPT-Workspace). Golem watches that one branch every two minutes while a request is open, judges it with fixed rules, shows the test result, the changed lines and a summary, and asks for a fix twice before it asks the owner.
- CodeBot, a built-in agent. It writes the prompts from the code at one exact commit, keeps a map of the code, and never writes app code. In a chat, "Write down an update request" does the first step; nothing is emailed from there until the owner presses Send.
- Emails of the prompts through AgentMail, to one address, after one permission. Each prompt goes out once, also after a crash.
- Approve starts the merge of one exact commit. Red points need a second yes.
- "Update done" when the new version can be installed, a reminder after a day without code.
- Supermemory: the code map and one note for each change, with their own switch.
- GitHub: the job "Publish". It publishes one approved change, goes back to an older version, or publishes main as it is.

Fixed
- Phone: a tap could be lost while the PC was away, because the page was drawn again under the finger.

Changed
- A commit message can no longer publish anything. `[release]` has no meaning any more.
- The tests on Windows and the installer moved into one shared job, so what is published goes through the same tests as every change.
- For update requests the GitHub key also needs ChatGPT-Workspace, and "Actions" set to read and write. Updates alone work as before.
- An own agent called CodeBot is now called "CodeBot (yours)".

## 4.10.0

New
- Golem checks the pages it makes against what you asked for. The AI writes up to ten checks, Golem runs them in the hidden window, fixes what fails and shows the list under "What Golem checked". A fix that makes it worse is taken back. It also tries a phone width, and finds dates taken in UTC, alert boxes, fields without a label and rows of buttons with the same name.
- Pages keep what you type into them, up to 200 KB each. "Clear what is saved in it" is under the three dots.
- Seven lessons for agents that write code, such as CodeBot: sort by the entered date, today without UTC, honest tests, the plan and the code agree, only say what is there, labels for repeated buttons, and code goes into a creation. They are in the Classroom and can be changed or deleted.
- A new habit, "Build small apps". The habits about testing, checking and saving were sharpened.
- "Fix with Claude" is also under every creation card in a chat.
- Usage: every key has its own card with where the requests came from (the chat, each agent, projects, Research, Classroom and more), use per model, and its limit. OpenRouter and Groq name the limit themselves, and so does Google when it says no. AgentMail and Supermemory are counted too.
- Usage: Athena (Nana), read from the count it keeps on this PC.
- Answers of projects and creations say which AI and which habit they were written with.

Fixed
- In a project, the answer of an agent did not show the card of what it made, the test, or a note about a limit.
- A page that the AI typed into its answer instead of saving it was never tested. Now it becomes a creation and is tested like one.
- For a request with the word "test" in it, the habit about testing went along instead of the one about building.
- One empty answer from the strong model sent the next two minutes of work to a lighter one. It now gets a second try, and so does a project task that fails for a passing reason.
- Names of creations that do not exist are taken out of answers.
- Phone: a new note that was not sent to the PC yet did not open when you tapped it.

## 4.9.0

New
- Creation boost: projects, and chats that make something, use the strongest free model there is and let it think longer. When its free limit is reached, Golem moves on to the next one, ends with its own AI, and says so. A model that is used up for the day is left alone until midnight Pacific time.
- Pick the AI for all projects, and another one for a single project: Gemini, OpenRouter, Groq, Ollama, Claude, OpenAI, Grok or DeepSeek. The key can be pasted in the same window. A model on this PC never hands over to one on the internet.
- A new page or picture is opened out of sight, one button and a few keys are pressed, and what is wrong is fixed, up to two times. The hidden window has no internet and is ended after 15 seconds. Can be switched off in Systems, AI provider.
- "Fix with Claude" on every creation: copies the code with a ready message, takes Claude's whole answer back, and saves it as the next version. Golem writes up to five notes on what was wrong and gives the ones that fit to later projects and creations. "Notes" on the Creations page shows them and deletes them. Private creations leave no notes.
- Golem's habits: 25 built-in skills for coding, testing, checking facts, research, writing and teamwork. The one that fits a request goes along with it, for Golem and every agent except Hermes. Each update brings the newest ones. They are under Plugins, Installed.
- With Supermemory connected, a copy of each habit is kept there and helps to find the one that fits. It has its own switch.

Changed
- The uploaded Better Agents plugin is switched off once, because the habits include it.

Fixed
- Page headers ran off the side when a plugin had a long description.
- The Copy buttons said "Copied" but put nothing on the clipboard.
- A used up free limit at Gemini was sometimes called missing credit.

## 4.8.0

New
- Pick who the Teacher in the Classroom is: Claude (the default), Gemini, Groq, OpenRouter, ChatGPT, Grok, DeepSeek, Ollama or the same AI as Golem. Each shows what it costs. A key is checked before it is saved. The agent that learns keeps using Golem's own AI, and the Teacher also writes and marks "Prove it".
- Until Claude has a key, Golem's own AI teaches, and the Classroom says so. Every Teacher message shows which AI wrote it.
- Grok, DeepSeek and Groq can also be Golem's own AI, and the Usage tab counts them.

Changed
- When an AI account has no credit left, Golem says that instead of calling it a limit.

## 4.7.0

New
- Classroom, in Modules: a group chat of you, a Teacher and one of your agents. One topic runs a whole lesson: explain, one question, the agent's answer, a strict check, one more try, and a rule that starts with "When". Teacher and agent are separate AI requests without tools, at most 6 for each lesson.
- An agent takes the lessons it understood along to its chats, project tasks and planning. They stay with that agent, can be changed, switched off and deleted, and keep earlier versions. When there are many, the ones that fit the question best are used, within a fixed size.
- A lesson from a chat with text from outside waits for your yes. Nothing that looks like a password, key or code is saved.
- "Prove it" asks the agent ten new questions without the lesson and with it, and shows both scores.
- Lessons and Classroom chats are in backups. Lessons go to Supermemory under "Memory", marked with agent and topic, and are deleted there too.

Changed
- Removing an agent that has lessons asks whether to delete them or give them to another agent.

## 4.6.0

New
- The Chats menu lists every chat in a part that scrolls by itself, with Golem Main, Orchestrator, Projects and Creations always below it.
- Creations: documents, code, web pages and SVG pictures, made with make_creation and change_creation. They open next to the chat with preview, code, versions, copy, download, own changes and "Use this version". Up to 30 versions each, encrypted, part of backups.
- Code of ten lines or more in an answer is kept as a creation too. Code from older chats is brought in once.
- Pages and pictures run in a frame at golem://creation with its own rules: no network, no storage, no Golem, no pop-ups, no microphone. A frame can no longer open the browser either.
- A page that gets stuck in an endless loop does not freeze Golem, and its process is ended when the page is closed.

Changed
- Projects moved from Modules to Chats and shows every project, with who works on it.
- Creations from a private chat live only in memory and go with the chat.

## 4.5.0

New
- Golem decides when to speak with fixed rules: a score, four messages a day, quiet times and good moments. Every decision and its reason is on the page Automations, What it noticed.
- Quiet check-ins on school days, a conflict catcher for 14 days ahead, and a comparison of coach email with the calendar.
- Watches that fire once and end, open loops with Push, Done and Drop, and a list of things already talked through.
- Golem learns from Dismiss, from what you act on, and from the marks in a briefing.
- Optional: the AI helps to sort new email. Off until you switch it on.

Changed
- The briefing has one fixed shape and comes at 6:00 (5:55 on days that start with shooting) unless you chose a time. It looks at the calendar and Canvas again first when the last look is over an hour old.
- New mail, Canvas news and deadlines no longer pop up one by one. Bedtime nudges, reminders you set and sign-in problems still do.
- Quiet hours start at 21:00 and end at 6:00 unless you changed them. The setting moved to Quiet times and alerts.

## 4.4.0

New
- Every project has a conversation. New messages can hand out more work, also after it finished. Older projects get theirs when opened.
- Looping an agent into a direct message, by asking, with a button or with @Name, turns it into a project. New built-in agent: Operator.
- Hermes Agent as a member of the team, over its own API server. Its questions and its requests for permission show up in the chat.
- To, Cc and details in every open email, recipients in the lists, Reply all with the right people for Gmail.

Changed
- A new chat shows only the turning ball with the assignment moons and the message box. Golem starts there unless you chose another page.
- The inbox with all email and all messages from Golem moved from Chats to Email.
- An open email is laid out like Gmail.

## 4.3.0

New
- Liquid glass look for the whole window, with Clear, Frosted and Off in Systems, Look.

Changed
- The brightness of the sky inside a pane is limited, so small grey text keeps a contrast of at least 4.5 to 1.

## 4.2.0

New
- Supermemory as Golem's memory: memories, knowledge and the owner's own chat words are kept there, changes and deletions follow, and chats use the facts it worked out. This PC keeps the full copy.
- A page that shows what it learned, with Forget, and a way to bring everything back on a new PC.

## 4.1.0

New
- AgentMail accounts, connected with an API key: inbox, search, conversations, spam, trash, labels, drafts and sending, next to the Gmail accounts.
- Emails that go out later, for AgentMail inboxes.
- A page to make, rename, switch off and delete AgentMail inboxes and to choose who can write to them.
- Reply to all and forward. Attaching files and saving received files, for Gmail and AgentMail.

Fixed
- Emails that only have an HTML version opened without their text.
- A library that reads web pages and HTML email was updated because of a security notice from 2026-12-22.

## 4.0.0

New
- New layout: Chats, Systems, Modules and Email on the far left, a list next to them, and the starry sky behind it all. Colours and shapes follow Claude.
- Inbox: email from all accounts and Golem's updates in one list. Golem opens on it.
- Agent team: an orchestrator, a researcher, a writer, a planner, a study coach and a reviewer, plus agents of your own. Compose writes to one of them or starts a project.
- Projects shows the tasks the team is working on, what each agent did, and the result.
- Email as its own section: folders, search, star, archive, read and unread, drafts and sending, for all accounts or one.
- Systems: the settings in four groups. Keys and sign-ins has every key and account on one page.
- Usage: Gemini for Golem, Gemini for Crew, Tavily and Steel.

Changed
- School, Grades and Planner were rebuilt for the new window and use the same data.
- Research, Computer and Recruiting are reached with the search bar.

Fixed
- A change could be lost if Golem was killed while Windows held a data file, for example during a virus scan. Golem now tries again at once and also finishes an interrupted save when it opens.

Removed
- The Command Center and every screen from Golem 2. Their data stays encrypted on the PC and in backups.
- The gold accent colour. Golem is clay now; the other four colours stay.

## 3.4.0

Changed
- Plugins are now packages in Claude's own format: skills, commands and connections in one file. The page has Installed and Discover, as in Claude. Everything that was connected before moves over by itself.

New
- Upload a plugin made for Claude (`.zip`, `.plugin`), a skill (`.skill`) or a single `SKILL.md`. Golem shows what is inside, and what will not work, before it installs anything.
- Create a plugin: write it yourself or let Golem write a first version. Save it as a file that follows Claude's format. A chat can make one too, after a yes.
- Plugin libraries on GitHub, with Anthropic's two public ones ready to open. One button installs and one updates.
- Type / in a chat for the skills and commands of your plugins. Golem also opens a fitting skill by itself.
- Google Calendar can also go through a Zapier account, with sign-ins only.

Not included on purpose
- Parts of a plugin that run programs on the PC: hooks, local servers, scripts. Golem names them when it shows the plugin.

## 3.3.2

Fixed
- Google sign-in stopped with "Golem could not see which account this is" when the Calendar or Gmail API was still off in the owner's project. Golem now learns the account from the sign-in itself, then names each switch that is off, links to it and checks again.

## 3.3.1

New
- The Google setup and sign-in windows explain Google's "Access blocked" page: add your address as a test user of your own project.

## 3.3.0

New
- Google calendars without a sign-in, read only: an API key for public calendars, and the secret iCal link for private ones. Both are stored in the vault. Repeating events, moved and cancelled days and time zones are worked out on this PC.

Changed
- When one calendar cannot be read, Golem keeps the events it already had from it instead of dropping them.

## 3.2.0

New
- One search bar at the top (Ctrl+K) for settings, tools, plugins, tabs, chats and pages of Windows' own Settings. A setting opens at the right line. The Search tab and a box inside Settings use the same search. A test compares the list with the settings pages, so nothing goes missing from it.

## 3.1.0

New
- Plugins: Golem connects to other services through MCP, the open standard Claude's connectors use. Over 30 services in the store, a search in the public MCP list, and any remote address of your own. You sign in on the service's own page. Each tool can be allowed, ask every time, or off; tools that change something can never be set to "allowed".
- Google Drive, Docs, Sheets, Slides and Tasks, through Google's own MCP servers.
- Setting up Google takes one page: it makes the project, switches on what is needed and makes the app details. Each account keeps the details it signed in with, so a second account does not break the first.

Changed
- When an AI provider refuses a message because of a plugin's tools, Golem answers without them and says so.

## 3.0.2

New
- Golem updates itself. It downloads a new version in the background, checks it, and shows "Update ready, restart". Nothing is installed before you press Restart, and a backup is made first. Add the update key once in Settings, Updates.

Fixed
- With the side menu hidden, the button that opens it again did nothing: it sat on the part of the window that Windows uses for dragging. A test now checks every button for this, and asks Windows itself.
- When Golem was killed within seconds of its very first start, it could not unlock its data afterwards. It now starts fresh by itself. Older data is never touched by this.

## 3.0.1

Fixed
- Chat with Google Gemini failed with "error 400 ... cannot be empty". Two Recruiting actions offered an empty choice, and Gemini then refuses the whole message. A test now checks every action against Gemini's rules.

## 3.0.0

New
- Window laid out like the Claude desktop app, with your Golem 2 tabs in the sidebar. Light and dark, five accent colours.
- Chat that can use tools, with permission levels, approvals, undo and an activity log.
- Command Center, Knowledge, Research with checked quotes, Computer control, Voice, Automations, Inbox, Recruiting Center, background checks, phone app.
- Gmail, Google Calendar and Canvas through their official ways.
- Everything on disk is encrypted. Keys and sign-ins are in a separate vault locked by Windows.

Changed
- Electron 45 instead of 40, which no longer gets security updates.
- The lock PIN is yours. The one built into 2.2 is gone.
- A new install starts empty, without sample items.

Removed
- Penthouse.
- Golem Actions (free PowerShell scripts) and the old Computer mode, which did not work in 2.2.

### Moving from 2.2

Happens by itself at the first start: copy, locked backup, read back, compare. If anything does not match, 2.2's data is left alone and Golem says so. The API key leaves plain storage at once. Other old copies go only after your yes in Settings, Privacy and lock.

### Data format

Each collection is one encrypted file with a format number. A newer Golem upgrades it step by step when it opens. An older Golem refuses a newer file instead of damaging it. The previous copy of each file is kept next to it.

## Going back

**To an earlier state of your data:** Settings, Backups, pick a backup, Restore. Golem makes a backup of the current state first.

**To Golem 2.2:**
1. In 3.0, leave "Old unencrypted copies" alone. If you already removed them, 2.2 starts empty.
2. Uninstall Golem 3. Your data folder stays.
3. Start Golem 2.2 again (release `Golemtag`). It finds its own old data. Type your Gemini key again.
4. What you added in 3.0 stays in the locked files and is there again when you reinstall 3.0.

**A damaged file:** Golem sets it aside, uses the previous copy, and says so in Settings, About.
