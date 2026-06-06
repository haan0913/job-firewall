# Job Firewall

Job Firewall is a browser-first assistant for spotting low-quality, misleading, or risky job postings before a user spends time applying. The public product name is **Job Firewall**. In-product action copy may use **Call Bullshit** for the user-triggered scan action.

## Product summary

Job Firewall reads the job page the user is already viewing, produces a structured red/yellow/green verdict, and explains why the post looks credible, vague, underpaid, suspicious, or not worth the user's time. It is designed for normal job seekers, not recruiters or employers.

## User flow

1. User installs the Chrome extension and signs in with Google.
2. User opens a job posting page.
3. User clicks the extension action, for example **Call Bullshit**.
4. The extension reads the active tab only after the click and extracts page text plus lightweight page metadata.
5. The backend checks cache and quota, calls the configured AI provider when needed, stores safe scan metadata, and returns an `ai_verdict.v1` response.
6. User sees the verdict, reasons, evidence snippets, and recommended next action.
7. Later, an opt-in deep check may use search providers such as Tavily, Brave, or Exa to verify company and posting claims.

## Developer setup

This repository is an npm-workspaces TypeScript monorepo foundation. It intentionally contains no app implementation yet.

Prerequisites:

- Node.js 20+
- npm 10+

Useful root commands:

```powershell
npm pkg get name workspaces
npm run build --if-present
npm run typecheck --if-present
```

Future workers may add package-specific scripts under `apps/*` and `packages/*`. Do not assume `pnpm`, `yarn`, `wrangler`, or `firebase` CLIs are installed unless you verify them locally.

## Architecture summary

- Extension: Chrome Manifest V3, likely WXT + TypeScript.
- Auth: Firebase Auth with Google sign-in.
- Backend: Cloudflare Workers + Hono.
- Data, cache, and quota: Cloudflare D1 + KV.
- AI: adapter-configurable cheap hosted model. Initial candidates include OpenAI GPT-5 nano and Gemini Flash / Flash-Lite, selected by backend environment configuration rather than hardcoded product behavior.
- Deep check: later opt-in path using Tavily, Brave, or Exa search.

See `docs/architecture.md` for details.

## No user API keys

Users must never paste or manage AI provider keys. Provider keys belong only in backend-managed secrets and environment configuration. The extension must authenticate users and call Job Firewall backend APIs, not third-party AI APIs directly.

## Current scaffold

- `apps/extension/` is reserved for the Chrome MV3 extension.
- `apps/backend/` is reserved for the Cloudflare Workers + Hono backend.
- `packages/schemas/` is reserved for shared contract/schema code.
- `packages/ai-adapters/` is reserved for backend-only AI provider adapters.
- `tests/fixtures/job-pages/` is reserved for future static job page fixtures.
