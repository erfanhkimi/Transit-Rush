# TRANSIT RUSH
A browser-based, top-down 2D arcade city exploration game about public transport problems. Reach destinations before deadlines while managing time, money and stress. A planned AI Transit Director creates disruptions based on how you play.

## Stack
React, TypeScript, Vite, Phaser 3, Tailwind CSS v4, LocalStorage, serverless API, Gemini API (future).

## Structure
```text
api/                serverless functions
docs/               design and contracts
frontend/public/    static assets
frontend/src/
  game/             Phaser code
  ai/  api/         AI logic and API client
  ui/               React UI and styles
  progression/      upgrades, currency, saves
  shared/           common types and constants
```

## Install and run
Needs Node.js 22.12 or newer.

```bash
npm install
npm run dev        # local server, usually http://localhost:5173
npm run build      # type check and production build
```

Copy `.env.example` to `.env` when API work starts. Never prefix the key with `VITE_`, which would expose it to the browser.

`npm run dev` does not run `api/`; that needs your serverless host's local tooling.

## Team responsibilities
- Person 1, gameplay: `frontend/src/game/`
- Person 2, AI and backend: `api/`, `frontend/src/ai/`, `frontend/src/api/`
- Person 3, UI and progression: `frontend/src/ui/`, `frontend/src/progression/`
- Shared: `docs/`, `frontend/src/shared/`, `frontend/public/assets/`
