# Cost Control

Job Firewall should feel instant and cheap for normal scans while preserving an upgrade path for deeper evidence checks.

## Default scan

Default scan is the click-triggered page scan from the active tab. It should use:

- Minimal extracted page text and metadata.
- Cache lookup before AI calls.
- Per-user quotas enforced by backend state.
- A cheap hosted model selected by backend adapter configuration.
- Short, structured outputs that map to `ai_verdict.v1`.

## Caching plan

Use cache keys based on normalized page URL plus stable content signals such as title, company, job title, and a content hash. Store enough metadata to avoid repeat model calls for identical or near-identical postings without keeping unnecessary raw page text.

Suggested cache tiers:

- KV: fast verdict/cache lookup by normalized key.
- D1: durable scan records, quota events, user/account state, and audit-friendly metadata.

## Quota plan

Start with simple daily or rolling-window quotas:

- Free users get a limited number of default scans.
- Authenticated state is required for quota-bearing backend scans.
- Cache hits may count cheaper or not count, depending on product policy.
- Deep checks should have a separate, lower quota because search-backed workflows cost more.

## Deep check

Deep check is opt-in and should not run as part of the default scan. A future deep-check worker may integrate Tavily, Brave, or Exa to verify company existence, reposting patterns, compensation claims, and suspicious duplicate listings.

Deep check should:

- Explain that it uses external search.
- Cost more quota than a default scan.
- Cache search-backed results separately.
- Avoid storing unnecessary third-party response payloads.

## Provider costs

Initial cheap hosted model candidates include OpenAI GPT-5 nano and Gemini Flash / Flash-Lite. The backend should choose the provider/model through environment configuration and adapter routing. Product code should not assume a single provider.
