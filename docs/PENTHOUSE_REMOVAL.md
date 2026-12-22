# Penthouse removal

Penthouse is gone for good: screens, scripts, styles, photos, room views, settings, storage and the home-screen option. The list of removed files with their fingerprints is in [PHASE_0_AUDIT.md](PHASE_0_AUDIT.md#4-penthouse-removal-inventory).

Search over every file in the repository (`git ls-files | xargs grep -il penthouse`). What is left:

| File | Why the word is there |
| --- | --- |
| `docs/PENTHOUSE_REMOVAL.md`, `docs/PHASE_0_AUDIT.md`, `docs/PHASE_LOG.md`, `docs/CHANGELOG.md`, `docs/FEATURE_STATUS.md` | Say that it was removed |
| `docs/history/GOLEM-2-ARCHITECTURE.md` | Old document, kept as history |
| `src/main/core/migrate.cjs` | Drops the old Penthouse settings when 2.2 data moves over |
| `tests/unit/core.test.cjs`, `tests/e2e/phase1.cjs` | Test that those settings are dropped |

No screen, asset, style, menu entry or build rule refers to it. Old Penthouse data is only inside the locked backup made before the upgrade. The black and gold look, the planet, the lacrosse ball and the Memory Tree were never part of Penthouse and are still there.
