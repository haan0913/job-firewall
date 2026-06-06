# Job Firewall Backend

Cloudflare Workers + Hono API scaffold for Job Firewall. This worker validates extension `page_scan.v1` payloads, enforces a small dev-auth/quota seam, uses KV for verdict caching when bound, and returns a locally generated mock `ai_verdict.v1` while real auth and AI adapters are still future work.

## Endpoints

- `GET /health` -> `{ status, service, version }`
- `POST /v1/scan`
  - Request body: `page_scan.v1` from `@job-firewall/schemas`.
  - Dev auth: send `x-job-firewall-dev-user: <local-user-id>` unless `AUTH_MODE=none` is set for local tests only.
  - Response: `{ verdict, quota, cache }` where `verdict` is validated as `ai_verdict.v1` and evidence quotes are grounded in the submitted page text.

## Storage bindings

`wrangler.toml` declares placeholder-only bindings:

- D1: `JOB_FIREWALL_DB`
- KV: `VERDICT_CACHE`

Do not commit real database IDs, KV namespace IDs, API keys, secrets, Firebase config secrets, or AI provider keys. Use Wrangler secrets and deployment-specific config outside Git for real environments.

## Commands

Run from `C:\AI_STATION\projects\job-firewall`:

```powershell
npm install
npm run typecheck --workspace @job-firewall/backend
npm run build --workspace @job-firewall/backend
npm run test --workspace @job-firewall/backend
npm run dev --workspace @job-firewall/backend
```

Apply local D1 migrations only after creating a real local/preview database binding:

```powershell
npx wrangler d1 migrations apply JOB_FIREWALL_DB --local --cwd apps/backend
```

Deploy only after replacing placeholder binding IDs through the approved non-secret deployment path:

```powershell
npm run deploy --workspace @job-firewall/backend
```

## Current seams

- Auth is intentionally dev-header-only. Firebase/JWT verification should be added behind `requireDevUser` or a dedicated Auth worker boundary.
- Verdict generation is a deterministic local mock. No OpenAI, Gemini, Tavily, or other external calls are made here.
- D1/KV are optional at runtime so tests do not require a Cloudflare account. Missing bindings use a safe dev fallback and report that mode in the response.
