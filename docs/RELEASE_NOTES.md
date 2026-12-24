## New in 4.13
- **Group Chat**, a new button on the left. It shows every message between your agents: tasks, questions, results, approvals, start and stop. Each project has its own chat, and each agent its own color.
- **Write to any agent there**, by picking its name or typing @ and the name. Without a name it goes to the Orchestrator.
- **Finished projects are saved** in a list. You can read, search and delete them, or press Follow up to start a new chat from one.
- **Cancel a project** for good. Before, you could only stop it.
- Stopping Hermes right after you sent a prompt now really stops it.
- Tested with a pretend AI, Hermes and AgentMail. Still to come: lockers, Chronos, Eshu, Gid Bot, and one allowance for a whole task.

## Also new, from 4.12
- **CodeBot's memory card**, on the Update Requests page. It holds short lessons from changes that went wrong and goes into every prompt. After a failed try CodeBot looks for the cause and adds a lesson by itself. You can add your own and remove any.
- **URC**, a new button on the left under Email. The Update Request Center shows every request, with the steps that are done and the ones still to come, and the finished ones below.
- **Clearer fix prompts.** They name only the tests that really failed, say what CodeBot thinks went wrong, and show the same error once instead of thirty times.
- **When your request changes what an old test expects**, the prompt says exactly which value may change. You still see it in red before you approve.
- **Broken code is caught in the first minute**, before the long tests on Windows start.
- A new branch without any change no longer counts as a try.
- Tested with a pretend ChatGPT, mailbox and GitHub, and with the real logs of the first request.

Installing by hand: run `Golem-Setup-4.13.0.exe`. Windows warns because it is not signed: choose More info, then Run anyway. Your data stays.
