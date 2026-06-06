# Contracts

These product-facing contracts are backed by runtime Zod schemas in `packages/schemas` and exported by `@job-firewall/schemas`.

Use these schemas as the shared source of truth for extension, backend, and AI-adapter boundaries. The contracts intentionally preserve the original Worker 0 camelCase product shapes while keeping AI evidence fields in the requested snake_case form.

## `page_scan.v1`

Purpose: payload produced by the extension after the user clicks the scan action on the active job posting tab.

Runtime schema: `packages/schemas/src/pageScan.ts`

```ts
type PageScan = {
  schemaVersion: "page_scan.v1";
  url: string; // valid URL
  title: string;
  selectedText?: string;
  visibleText: string; // normalized and capped at 60,000 chars
  headings: Array<{
    level: 1 | 2 | 3 | 4 | 5 | 6;
    text: string;
  }>;
  detected: {
    jobTitle?: string;
    company?: string;
    recruiterName?: string;
    pay?: string;
    location?: string;
    employmentType?: string;
    sourcePlatform?: string;
  };
  contentHash: string;
  timestamp: string; // ISO datetime with offset, for example 2026-05-27T12:00:00.000Z
};
```

Notes:

- `visibleText` is the primary current-page text used for low-cost analysis and quote grounding.
- `selectedText` is optional and may be used when the user highlighted relevant text before scanning.
- `headings` preserve lightweight page structure without storing full markup.
- `detected` contains best-effort extracted fields only; absence means unknown, not false.
- `contentHash` should be stable for equivalent normalized page content so backend cache/quota workers can dedupe scans.

## `ai_verdict.v1`

Purpose: backend/AI verdict payload returned after cache/quota checks and any configured AI-adapter call.

Runtime schema: `packages/schemas/src/aiVerdict.ts`

```ts
type AiVerdict = {
  schemaVersion: "ai_verdict.v1";
  bullshit_score: number; // integer 0-100
  verdict:
    | "likely_legit_low_flags"
    | "fake_scam"
    | "real_company_misleading_role"
    | "direct_sales_fundraising_mlmish"
    | "ghost_low_roi"
    | "unknown_insufficient_evidence";
  confidence: number; // 0-1
  flags: Array<{
    code: string;
    severity: "low" | "medium" | "high";
    category: string;
    explanation: string;
    evidence_quote_ids: string[];
  }>;
  evidence_quotes: Array<{
    id: string;
    quote: string;
    source: "current_page";
    why_it_matters: string;
  }>;
  recruiter_questions: string[];
  recommendation: "apply" | "skip" | "investigate";
  missing_info: string[];
  deep_check_recommended: boolean;
  safety_privacy_note?: string;
};
```

Notes:

- `bullshit_score` is normalized from 0 to 100, where higher means more suspicious or lower ROI.
- `flags[].evidence_quote_ids` must reference IDs present in `evidence_quotes`.
- `evidence_quotes[].quote` must be a short quote from the current page. The helper `assertEvidenceQuotesComeFromPage(verdict, pageScan)` verifies each quote appears in `visibleText`, `selectedText`, or heading text and throws `EvidenceQuoteGroundingError` on failure.
- `deep_check_recommended` is a recommendation only; actual deep checks remain opt-in and should respect cost/quota controls.
- `safety_privacy_note` is optional product copy for privacy or anti-scam caution.

## Shared package API

`@job-firewall/schemas` exports:

- `pageScanSchema`, `parsePageScan(input)`, and inferred `PageScan` type.
- `aiVerdictSchema`, `parseAiVerdict(input)`, and inferred `AiVerdict` type.
- `assertEvidenceQuotesComeFromPage(verdict, pageScan)` plus `EvidenceQuoteGroundingError` and structured grounding result types.
