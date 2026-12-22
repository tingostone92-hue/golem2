# Golem 3

A personal command center for Windows: chat, computer control, research, school, training, recruiting and automations in one window. Everything is stored on the PC, encrypted.

- Install and first start: [docs/USER_GUIDE.md](docs/USER_GUIDE.md)
- What works and what does not: [docs/FEATURE_STATUS.md](docs/FEATURE_STATUS.md)
- How it is built: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)
- Security: [docs/THREAT_MODEL.md](docs/THREAT_MODEL.md)

## For developers

```
npm install
npm start          # run from source
npm test           # unit tests
npm run test:e2e   # drives the real app (on Linux: xvfb-run -a npm run test:e2e)
npm run dist       # Windows installer in dist/
```

`src/main` holds all logic and data access. `src/renderer/shell` is the window. `src/renderer/legacy` holds the tabs that came from Golem 2 and runs in a frame without its own access to anything. `src/shared` is used by both sides.

Rules: never commit keys, tokens, PINs or personal data. The model can only act through registered actions (`src/main/core/actions.cjs`), and every action goes through `permissions.cjs`.
