## New in 4.11
- **Update Requests**, a new tab under **Email**. Type what should change in Golem. CodeBot writes the prompt, Orchestrator emails it, ChatGPT writes the code on its own branch, CodeBot checks it, and you approve. GitHub then merges it and publishes the new version. "Update done" comes when it can be installed.
- **CodeBot** is a built-in member of your crew. A reset cannot remove it. If you have an agent of your own with that name, it stays as "CodeBot (yours)".
- **One yes for the emails.** Orchestrator sends only update requests, only to the one address you set, and each prompt only once unless you press Resend. Copy prompt always works too.
- **What changed, in plain words.** Anything about security, keys, permissions or tests, and anything you did not ask for, is marked in red and needs a second yes. The updater and the jobs on GitHub cannot be changed this way.
- **Two tries to fix.** When a check fails, CodeBot asks ChatGPT to fix it on the same branch. After two tries it asks you.
- **Take back an update** on the same page, for versions from 4.11 on. Your data stays.
- **Supermemory** also gets CodeBot's map of the code and a short note about each change. You can switch it off there.
- **Phone:** a tap no longer gets lost while your PC is away.
- It needs a copy of the code on GitHub, and your GitHub key must be allowed to start Publish. "Check the connection" shows what is missing.
- Tested with a pretend ChatGPT, a pretend mailbox and a pretend GitHub, not yet with the real ones.

Installing by hand: run `Golem-Setup-4.11.0.exe`. Windows warns because it is not signed: choose More info, then Run anyway. Your data stays.
