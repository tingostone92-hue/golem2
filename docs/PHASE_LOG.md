# Phase log

What was built in each phase and how it was checked. The state of every feature is in [FEATURE_STATUS.md](FEATURE_STATUS.md).

## Phase 0: audit

See [PHASE_0_AUDIT.md](PHASE_0_AUDIT.md).

## Phase 1: foundations

Built
- Penthouse, its photos and its settings are gone from the source and the package. Old Penthouse data only survives inside the sealed pre-upgrade backup.
- Encrypted storage for everything (AES-256-GCM, key wrapped by Windows DPAPI). API keys live in a separate vault that only the main process can read.
- Move from 2.2: copy, sealed backup, read back from disk, compare. The API key leaves plain storage at once; the other old copies go only after a yes.
- Permission levels 0 to 4 per area, approval cards tied to the exact input, an activity log with reasons, undo for list changes, a pause switch.
- New window modelled on the Claude desktop app, with the Golem 2 tabs in the sidebar. Chat can act through tools, shows each step, and can be stopped.
- Memory with a review inbox, sources, versions, conflicts and undo.
- Sentry lock with the owner's own PIN, hashed. The PIN that was in the 2.2 source is gone.
- Reminders run in the background process, with Done and Snooze.
- Backups: daily, before big changes, and passphrase-protected exports.

Checked
- `npm test` and `npm run test:e2e`: all pass. The upgrade test makes a real 2.2 style profile, upgrades it, and searches every byte on disk for the old key and memories.

Changed on purpose
- Sample items are no longer added on a new install.
- Golem Actions (free PowerShell scripts) and the old Computer mode did not work in 2.2 and were removed. Phase 2 replaces them with a fixed list of typed commands.
- Spell check is off, because Chromium would download word lists from Google.
