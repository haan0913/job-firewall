# Implementation Ledger

## 2026-05-27 — Worker Foundation

Scope: create the foundational Job Firewall project scaffold under `C:\AI_STATION\projects\job-firewall` only.

Created:

- npm-workspaces root `package.json` with placeholder workspace scripts.
- Root documentation: `README.md`, `AGENTS.md`, `.gitignore`, `tsconfig.base.json`.
- Architecture and planning docs under `docs/`.
- Empty future-worker directories with `.gitkeep` placeholders.

Decisions recorded:

- Public product name is **Job Firewall**.
- In-product action copy may use **Call Bullshit**.
- Extension should be Chrome MV3, likely WXT + TypeScript.
- Auth should use Firebase Auth with Google.
- Backend should use Cloudflare Workers + Hono.
- Data/cache/quota should use Cloudflare D1 + KV.
- AI should be selected through backend provider adapters, with cheap hosted models such as OpenAI GPT-5 nano or Gemini Flash / Flash-Lite as initial candidates.
- Deep check should be opt-in and search-backed later, not part of the default scan.
- Users should not provide or manage provider API keys.

Out of scope for this worker:

- No extension implementation.
- No backend implementation.
- No Firebase, Cloudflare, AI adapter, or schema code.
- No real tests beyond placeholder root script wiring.
- No secrets or environment values.

Recommended next workers:

1. Contracts worker: implement shared TypeScript types and validation for `page_scan.v1` and `ai_verdict.v1` in `packages/schemas`.
2. Backend foundation worker: create Cloudflare Workers + Hono skeleton with health route, environment shape, quota/cache interfaces, and no real provider calls yet.
3. Extension foundation worker: create WXT MV3 shell with click-to-read active tab extraction and mocked backend response.
4. AI adapter worker: implement backend-only adapter interface and one env-selected cheap model provider behind the interface.
5. Auth worker: wire Firebase Auth client/server verification after the backend and extension skeletons exist.
