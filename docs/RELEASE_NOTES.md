## New in 6.4
- **Tutor bot no longer guesses at algebra.** Before he says that a step is right or wrong, Golem works it out exactly, with real fractions. This works on calls and in the chat.
- **Start right away.** On the call page, press **Math** or **French** under Tutor bot.
- **An asteroid shower when you unlock Golem.** It takes two seconds and you can already click. Switch it off, or press **See it**, in **Systems**, under how Golem looks. It stays off with **Less movement**.
- **Press Set up again once** in **Systems, Texting and calls** after this update, so the calls get Tutor bot's new skills and High John's memory too.

Installing by hand: run `Golem-Setup-6.4.7.exe`. Windows warns because it is not signed: choose More info, then Run anyway. Your data stays.

Checked with 4,000 random problems of five kinds, and with a pretend Gemini. A real call has not been tried. To test it, show him three algebra problems and get one step wrong on purpose.

## New in 5.18
- **From an idea to a project.** Tell **Chronos** your idea in the Group Chat. Press **Start project** and CodeBot writes the code, or **Start, ChatGPT writes the code** and you get a prompt to copy.
- **Paste the answer back** in the same chat. Reviewer tests it first, and Gid Bot asks for your yes. If it does not work, copy what is wrong and give that to ChatGPT.
- **Research with Chronos.** Open **Productivity, Research notes**, type a topic, and Chronos sits beside the page in the browser. Press **Save to notes** under an answer to keep it with its sources.

Tested the whole way with a pretend AI and the real test window: code that breaks, code that works, a yes and a no. To try it, take one small idea through once each way.

## New in 5.17
- **Grade as you work.** In the **Browser** tab, press **Ask**, then **GradeBot**, then **Grade this**. It checks the page you have open against the rubric, part by part, with a hint for what is missing.
- **It takes only your work:** what you selected, your Google Doc, or the text in the editor. Menus and small fields stay out. Nothing is sent until you press the button.
- **Rubric on a page or in a handout?** Select it and press **Use what I selected as the rubric**.
- Your work goes to your AI when you press the button. Golem keeps only what the check said.

Tested with pretend pages and a pretend AI. To try it, open an assignment and a draft in the Browser tab and press Grade this.

## New in 5.16
- **Before work is due, Golem now tells you what is missing.** Evening before and one hour before: not finished, which part of the rubric is not there yet, or ready to turn in. You always turn it in yourself.
- **Tell it how far you are.** Open **School**, press **Rubric** or **Progress** next to an assignment, and pick a step. **Set targets** suggests when to be started, half done and finished, and asks you at each one.
- **Link your Google Doc** and Golem sees how long it is, without AI. This needs Google Docs connected in **Plugins**. Some schools do not allow that.
- **GradeBot can check that Doc by itself** right before it is due. This is off until you switch it on for an assignment, because the Doc goes to your AI then.

Tested with a pretend Canvas, a pretend Google and a pretend AI. To try it, add an assignment that is due in two hours and leave it half done.

## New in 5.15
- **Check your work against the rubric.** Open **School** and press **Rubric** next to an assignment. Paste your work, or add a file or a photo, and press **Check it**.
- **GradeBot goes line by line.** Each part says **Meets**, **Not yet** or **Cannot tell**, with a reason and a hint. It never tells you a grade, because only your teacher decides that, and it never writes the work for you.
- **RubricChaser saves rubrics by itself** when your teacher posts them in Canvas. This needs the Canvas access token. Is the rubric on paper? Paste it.
- **It saves AI use.** Rubrics are kept without AI, lengths are counted by code, and the same work is never sent twice.
- **GradeBot's AI** can be a different one: choose it in its locker.

Tested with a pretend Canvas and a pretend AI. To see how far you can trust it, run it on something your teacher already graded and compare.

## New in 5.14
- **High John remembers everything.** Tell the Researcher something on Monday and ask High John on Friday. He finds it in your chats with any agent, projects, group chats, lessons, notes, calls and texts.
- **Knowledge, High John's memory** shows what he may use, with a switch for each kind and a place to try it. Private items stay out unless you switch them on, and keys and passwords never go in.
- **In texts and video calls too, if you want.** Switch on **Memory in texts and calls** and he remembers there. Tutor bot then also knows your classes and what you found hard before. It is off now, because it puts a copy in your own Cloudflare account.
- **It works without Supermemory.** If you connect a key there, he also gets what it worked out about you.
- **To use memory in texts and calls:** press **Set up again** in **Systems, Texting and calls** with a Cloudflare token. If you skipped that in 5.13, once is enough for both.

Tested with a pretend Gemini, Cloudflare and Supermemory. How well he picks the right memory in real talks is for you to judge.

## New in 5.13
- **Ask about the page you are on.** In **Browser**, press **Ask**. The **Researcher** answers with the open page in view, and **Chronos** and **Apollo** are there too. Nothing is read before you press Send.
- **High John can point.** On a video call, ask "which button is it?" and he puts a ring around the thing. The ring follows it when the camera moves.
- **Your calls** are now on the **Call** page: who, when, how long, how many tokens and what was said. Never sound or pictures.
- **A live token counter** shows during every call.
- **Tutor bot has a calm voice.** Pick another one, and hear each first, in **Systems, Texting and calls**.
- **One thing to do:** press **Set up again** in **Systems, Texting and calls** with a Cloudflare token. The ring, the new voice and the counter on video calls start after that.

The ring was tested with filmed pretend cameras, not on a real phone. Gemini was a pretend one, so how well it finds things and how the voices sound is for you to hear.

## New in 5.12
- **You can see who is working.** Each team and each of the staff has its own loading animation: a checklist that ticks itself for **Productivity**, code blocks that stack up for **Development**, a gold ring for **High John**, a clock for **Chronos**, a hopping envelope for **Eshu** and a radar for **Gid Bot**.
- With **Reduce motion** on, they stand still.

## New in 5.11
- **Two teams with a lead each.** Apollo leads **Productivity** (school, grades, calendar). **Titan** is new and leads **Development** (research, writing, planning, code). Chronos, Eshu and Gid Bot work around them.
- **Ask High John how something is going.** He asks Apollo or Titan and tells you what they say. He can also search what your agents said to each other in every project.
- **Every agent is back on the team page**, sorted by team. **New project** lets you choose who leads it.
- **Study coach is now Tutor bot.** Its lockers and lessons came along. Your old projects still open, with Apollo as their lead.
- Fixed: a change could be lost when Golem was closed by force at the moment Windows still held the file.

Tested with a pretend AI. GradeBot, RubricChaser and your progress targets are still mostly instructions. Their real tools come in later updates.

## New in 5.10
- **Video call High John or Tutor bot.** They hear you, see what your camera sees, and answer out loud. Ask High John what is around you, or show Tutor bot a math problem.
- **Set it up once** in **Systems, Texting and calls**: a free Cloudflare account and the Gemini key that Golem already uses. For calls alone, leave the Sendblue fields empty. If you set up texting in 5.9, press **Set up again**.
- **To call:** open **Call** on your computer, scan the code with your phone, or text High John "video call". It works while your computer is off.
- It is a private web page, not Apple's FaceTime, because Apple has no way for an app like Golem to answer FaceTime.
- The page shows in red when the camera is on, and leaving it ends the call. Golem saves the words of a call, never the sound or the pictures. On Gemini's free plan Google may use what it gets to improve its products.

Tested with a pretend Gemini, camera and microphone, and in Cloudflare's own test runtime. No real call was made, so try a short one first. They can misread or miss things.

## New in 5.9
- **Text High John**, also with your computer off. Set it up once in **Systems, Texting**. You need your two Sendblue keys, a free Cloudflare account and the Gemini key that Golem already uses.
- **Only your own phone** gets an answer.
- High John knows a copy of your schoolwork, calendar and tasks, and says how old it is. You choose which of them with switches.
- Ask High John to remember something, and Golem offers it to you with **Add to planner** the next time it is open.
- Phone calls are not part of this yet.

Tested with a pretend Sendblue and Gemini, and in Cloudflare's own test runtime. No real text was sent, so press **Send test** first.

## New in 5.8
- **One sender.** Everything Golem emails you now comes from Eshu, and each email says which agent it is from, like "GradeBot: Test from Golem".
- **Set it up once:** open **Develop, Agents and lockers, Eshu**. Paste the AgentMail key of the account that has Eshu's inbox and press **Connect**, save your own email address, and switch on **Use this inbox**. Until then nothing is emailed, and everything stays in Golem as before.
- **Try it:** press **Send test** there, or write "Send a test from GradeBot" in a chat.
- **Only things to act on** are emailed: work that is due or not turned in, questions that need your yes, and finished projects. You choose with switches. What you already saw in Golem is not emailed.
- Chronos and Gid Bot can still have an inbox to receive mail. Their answers come from Eshu.

Tested with a pretend AgentMail. No real email was sent, so send yourself a test first.

## New in 5.7
- **Is it turned in?** Golem looks in the evening and one hour before work is due, and tells you what Canvas does not have yet. Also when you had ticked it off.
- This needs a Canvas access token: **Systems, Accounts, Canvas, Add an access token**. If your school does not allow one, Golem asks you instead, with **Turned in** and **Not yet**.
- **School** shows for each assignment whether it is turned in, graded or still open, and who says so.
- New assignments and grades reach you at the next good moment, not only with the next briefing.
- Your weekly training time is now a setting on your PC and no longer part of the program. Golem takes it over from your calendar, or asks you to add it once.

Tested with a pretend Canvas. A real school was not part of the tests, so compare School with Canvas for a few assignments first. Golem only reads. It never turns anything in.

## New in 5.6
- **The browser is a tab in Golem's own window**, laid out like Chrome: tabs on top, then the address bar, then the page. No second window opens any more. Links from other parts of Golem open there too.
- **Choose the account to sign in with** in **Systems, Browser**, or with the round button next to the address bar. Each account has its own sign-ins, so your school account and your own can both stay signed in. Tabs that are open keep the account they started with.
- The buttons of the browser work. In 5.5.1 Golem blocked its own browser window, so the address bar, the tabs and Apollo in it did nothing.
- Golem's browser is built on the same engine as Chrome, but it is not the Chrome on your PC: your Chrome bookmarks, passwords and sign-ins are not in it.
- Google may refuse to sign you in inside another app. Golem then offers to open that page in your usual browser.

Tested with a small website of its own in place of the internet. A real sign-in to Google and Windows itself were not part of the tests.

## New in 5.5.1
- Apollo and the productivity specialists are visible in the agent list. Productivity chats and missions are grouped separately.
- Call view supports spoken agent conversations and a local-only camera preview.
- Browser sessions open in Golem with tabs, Apollo chat and missions, session history, and browser-chat filtering.
- Golem publishes bounded agent findings and a navigation/tool guide for Anansi to the connected Supermemory workspace when sharing is enabled. Locate and launch an installed Anansi app from its Golem page.
- Chat token counts are estimates; time tracking is approximate.
- Canvas/calendar scanning, proactive Apollo notifications, video sharing with agents and direct Anansi app-control are not included in this release.

Installing by hand: run `Golem-Setup-5.5.1.exe`. Windows warns because it is not signed: choose More info, then Run anyway. Your data stays.

## New in 5.0
- **Lockers.** Press an agent's name in the Group Chat to open its locker. Switch it on or off, set how far it may go in each area, pick its AI, or give it extra instructions. Only you can change a locker, and every change can be undone.
- **Chronos** knows your projects and Golem's code. Ask it if something is possible. If it is, you get a **Start project** button.
- **Eshu** is the messenger. It tells you when a project is done.
- **Gid Bot** is the watchman. It checks the real test results, sends failed work back, and asks you when something needs your yes. A project now counts as done only when its tests passed.
- **Approve by email, with a password.** Off until you set it up in Gid Bot's locker. Never type that password in a chat.
- **Shared memory** for Chronos and Gid Bot, off until you switch it on. The locker shows what it uses of your free Supermemory credit.
- **A briefing for Anansi** after each project. Golem cannot reach Anansi yet, so it is saved as a note in Knowledge.

What you set up yourself, in the lockers: your own email address, the three inboxes, the password, and the shared memory. Everything else works without that.

Tested with a pretend AI, AgentMail and Supermemory. No real email, key or AI was part of the tests.

Installing by hand: run `Golem-Setup-5.0.0.exe`. Windows warns because it is not signed: choose More info, then Run anyway. Your data stays.
