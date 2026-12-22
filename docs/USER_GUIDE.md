# Golem 3: how to use it

## Install

1. Run `Golem-Setup-3.0.2.exe`. It installs for your Windows account only and never asks for administrator rights.
2. Windows may say "Windows protected your PC", because the installer is not signed (a certificate costs money every year). Compare the file with `SHA256.txt` if you want to be sure, then choose **More info, Run anyway**. A managed school PC can block unsigned apps completely. Only the people who manage it can change that.
3. If Golem 2.2 was on this PC, your data moves over by itself. A locked backup is made first. The old copies stay until you say yes in **Settings, Privacy and lock**.
4. Golem asks a few questions the first time, such as which AI to use.

Golem keeps running by the clock when you close the window, so reminders arrive. Quit it from its icon there, or switch that off in **Settings, General**. It starts with Windows only if you turn that on.

## Updates

Golem looks for a new version when it starts and every 4 hours, and downloads it in the background. Then **Update ready, restart** shows at the top. Press it when it suits you. Golem closes, updates and opens again.

The repository is private, so Golem needs a key once:

1. Open **Settings, Updates** and press **Open the GitHub page**. Sign in.
2. Under **Repository access** choose **Only select repositories** and pick **golem2**.
3. Press **Generate token**, copy it, paste it in Golem and press **Save**.

The key can only read that one repository. You can remove it in Golem, or delete it on GitHub, at any time.

## The window

The left side has Golem's own pages (Command Center, Inbox, Research, Computer, Automations, Recruiting, Knowledge), then your tabs from Golem 2, then your chats. Hide, show and reorder tabs in **Settings, Look and sidebar**. That page also has the colours, light and dark, and the text size.

| Keys | What happens |
| --- | --- |
| Ctrl + Shift + G | Show or hide Golem, from any app |
| Ctrl + Shift + Space | Talk to Golem |
| Ctrl + Alt + S | Stop everything Golem is doing on the computer |
| Ctrl + K | Find a page, chat or setting |
| Ctrl + Shift + L | Lock Golem with your PIN |

## Choose an AI

**Settings, AI provider.** Keys are locked with Windows and never shown again.

- **Google Gemini** has a free tier and can also listen to your voice. Google's terms say you must be 18 or older to use the API, and text sent on the free tier may be read by people at Google and used to improve its products. Decide this with a parent.
- **Anthropic, OpenAI, OpenRouter** cost money per use and have their own age rules.
- **Ollama** runs on your PC and sends nothing out. It needs a model on the PC and is slow without a graphics card.

Without an AI, the lists, planner, reminders, Canvas link, inbox, Command Center and phone sync still work. Chat, research summaries and drafts do not.

## What Golem may do

**Settings, Permissions** has one level per area. Everything starts at "read" or lower.

- Changes to your own lists can be undone from the message or the activity log.
- Sending an email, removing an event and anything else that cannot be taken back always asks, and shows exactly what will happen. No setting turns that off.
- After Golem has read outside text, such as a web page or an email, it asks before any change.
- **Pause Golem** stops all of it at once.
- The **Activity log** shows what happened, when and why.

## Connect Gmail and Google Calendar

You do every sign-in yourself, on Google's own page. Never give Golem, or anyone helping you, your password or a code.

1. Make a Gmail account for Golem, or use one you have. Turn on 2-step verification.
2. Open the [Google Cloud console](https://console.cloud.google.com/), sign in with that account and make a project. It is free.
3. Switch on the [Gmail API](https://console.cloud.google.com/apis/library/gmail.googleapis.com) and the [Calendar API](https://console.cloud.google.com/apis/library/calendar-json.googleapis.com).
4. In [Google Auth Platform](https://console.cloud.google.com/auth/overview) choose **External**, and add every address you want to connect as a **test user**.
5. Under [Clients](https://console.cloud.google.com/auth/clients) create one of the type **Desktop app** and download its JSON file.
6. In Golem open **Settings, Accounts**, choose that file, then **Connect** and tick what Golem may do.

Good to know: Google shows "Google hasn't verified this app", because it is your own app. While the project is in testing, Google ends the sign-in after 7 days and you press **Connect again**. Google has no permission for drafts alone: "Save drafts" also allows sending, so Golem adds its own rule and asks every time. A school or work account can be blocked by the people who run it.

## Connect Canvas

- **Calendar link (works at most schools):** in Canvas open Calendar, press **Calendar Feed**, copy the link, and paste it in **Settings, Accounts, Canvas**. Golem then knows assignments and due dates.
- **Canvas emails:** if your Canvas emails arrive in a mailbox that is connected, Golem reads new, changed and graded assignments from them.
- **Access token:** only if your school allows it (Canvas, Account, Settings, New access token). Many schools have switched this off.

Golem only reads. It cannot hand in work, post or message a teacher.

## Computer

Open **Computer**, say what you want, and read the plan. Nothing is looked at or clicked before you press **Start**. A bar and a frame show when Golem is working. It stops when you press Stop, press Ctrl + Alt + S, or move the mouse yourself. Golem refuses terminals, password managers and Windows security windows. Pictures of the screen go to your chosen AI while a session runs, and are not saved.

## Voice

Hold Ctrl + Shift + Space, or press the microphone. The light is on whenever the microphone is. "Hey Golem" is experimental and off.

## Automations

Pick a ready-made one or build your own from blocks. **Test** runs it with sample data and changes nothing. A new automation stays off until you switch it on. Every run is kept with what came in and what came out.

## Phone

**Settings, Phone.** It is off until you switch it on.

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
- **Settings, Backups, Export** makes a file with your own passphrase that opens anywhere. Do this now and then and keep it on a USB stick. If Windows is reinstalled, this file is the only way back. Nobody can recover a forgotten passphrase.
- Backups never hold account sign-ins, API keys or phone keys. You add those again.

## When something is wrong

| What you see | What to do |
| --- | --- |
| "Golem cannot unlock its data" | Your Windows account changed. Choose "Put it aside and start fresh", then restore an exported backup. Nothing is deleted. |
| A Google account says "Sign in again" | Normal every 7 days in testing. Press **Connect again**. |
| The phone says it is not connected | Check that the PC is awake and Golem is open. |
| You want Golem 2.2 back | See [CHANGELOG.md](CHANGELOG.md#going-back). |
| You want Golem gone | Windows Settings, Apps, Golem, Uninstall. Your data stays in `%APPDATA%\golem-desktop`. Delete that folder to remove it too. |
