# Architecture

Job Firewall is a browser-first job-posting quality and risk detector. The system should make cheap, fast page-level checks by default and reserve expensive or web-search-backed analysis for explicit deep checks.

## Approved architecture

| Layer | Choice | Notes |
| --- | --- | --- |
| Browser extension | Chrome MV3, likely WXT + TypeScript | User-triggered scan from active job page. |
| Auth | Firebase Auth with Google | Extension signs the user in; backend verifies identity before quota-bearing work. |
| Backend | Cloudflare Workers + Hono | Public API boundary, quota enforcement, cache checks, AI orchestration. |
| Data/cache/quota | Cloudflare D1 + KV | D1 for durable relational-ish records and quota/account state; KV for fast cache entries where appropriate. |
| AI | Provider-adapter configurable cheap hosted model | Initial candidates include OpenAI GPT-5 nano and Gemini Flash / Flash-Lite. Provider selection belongs in backend environment configuration. |
| Deep check | Opt-in Tavily/Brave/Exa later | Not part of default scan. Used for company/posting verification when user asks for deeper evidence. |

## Core request path

1. User clicks extension action on a job posting page.
2. Extension extracts `page_scan.v1` data from the active tab after the click.
3. Extension sends the scan payload to the backend with authenticated user context.
4. Backend validates shape, checks user quota, normalizes/cache-keys the page, and returns cached verdict when available.
5. Backend calls the configured AI adapter only when cache/quota rules allow it.
6. Backend returns an `ai_verdict.v1` response with verdict, confidence, reasons, evidence snippets, and recommended action.

## Provider-adapter rule

AI provider choice must stay backend-configurable. Product copy and shared docs may mention likely default candidates, but implementation should route through an adapter boundary so cost, quality, latency, and vendor availability can change without rewriting extension behavior.

No user-facing flow should require users to supply model-provider API keys. Secrets live in backend-managed environment variables or secret stores only.

## Privacy and permission principles

- Prefer `activeTab` and user-click initiated reads over broad host permissions.
- Read only the page content required for the scan.
- Avoid storing raw page text longer than necessary unless a future retention policy explicitly allows it.
- Store safe metadata, verdicts, cache keys, and quota events deliberately.

## Future package boundaries

- `apps/extension`: MV3 extension UI, content extraction, Firebase client auth, backend API client.
- `apps/backend`: Cloudflare Worker, Hono routes, Firebase token verification, D1/KV quota/cache, adapter orchestration.
- `packages/schemas`: shared documented contracts and runtime validation when implementation begins.
- `packages/ai-adapters`: backend-only provider adapter interfaces and provider implementations.
