# @job-firewall/ai-adapters

Provider boundary package for turning `page_scan.v1` into grounded `ai_verdict.v1` results.

## Exports

- `AiVerdictAdapter`
- `GenerateVerdictInput`
- `GenerateVerdictResult`
- `createAiAdapter(config)`
- `MockVerdictAdapter` / `createMockVerdict(pageScan)`
- `OpenAiCompatibleVerdictAdapter`
- `GeminiVerdictAdapter`
- `ProviderNotConfiguredError`
- `buildVerdictPrompt(pageScan)`

All adapters validate output with `parseAiVerdict` and ground evidence through `assertEvidenceQuotesComeFromPage` before returning a verdict.

## Backend configuration shape

The backend should own all provider keys. The browser extension must never receive or request AI provider keys.

Example environment names only:

```text
AI_PROVIDER=mock|openai-compatible|gemini
OPENAI_COMPATIBLE_MODEL=gpt-5-nano
OPENAI_COMPATIBLE_API_KEY=example-env-var-only
OPENAI_COMPATIBLE_BASE_URL=https://api.openai.com/v1
GEMINI_MODEL=gemini-2.5-flash-lite
GEMINI_API_KEY=example-env-var-only
```

Do not commit real values. Use Cloudflare Worker secrets or equivalent secret storage later.

## Usage sketch

```ts
import { createAiAdapter } from "@job-firewall/ai-adapters";

const adapter = createAiAdapter({ provider: "mock" });
const result = await adapter.generateVerdict({ pageScan });
```

For later backend integration, map `AI_PROVIDER` to one of the adapter providers and pass Worker bindings/env into the adapter config. Provider adapters use `fetch` and do not require provider SDKs, which keeps the boundary Cloudflare-compatible.

## Test safety

Package tests use the mock adapter and not-configured provider checks only. They do not make real provider calls and do not require secrets.
