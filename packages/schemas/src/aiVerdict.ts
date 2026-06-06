import { z } from "zod";
import type { PageScan } from "./pageScan.js";

export const AI_VERDICT_SCHEMA_VERSION = "ai_verdict.v1" as const;

export const aiVerdictValueSchema = z.enum([
  "likely_legit_low_flags",
  "fake_scam",
  "real_company_misleading_role",
  "direct_sales_fundraising_mlmish",
  "ghost_low_roi",
  "unknown_insufficient_evidence",
]);

export const flagSeveritySchema = z.enum(["low", "medium", "high"]);
export const evidenceQuoteSourceSchema = z.literal("current_page");
export const recommendationSchema = z.enum(["apply", "skip", "investigate"]);

export const verdictFlagSchema = z
  .object({
    code: z.string().trim().min(1).max(120),
    severity: flagSeveritySchema,
    category: z.string().trim().min(1).max(120),
    explanation: z.string().trim().min(1).max(2_000),
    evidence_quote_ids: z.array(z.string().trim().min(1).max(120)).max(25),
  })
  .strict();

export const evidenceQuoteSchema = z
  .object({
    id: z.string().trim().min(1).max(120),
    quote: z.string().trim().min(1).max(1_000),
    source: evidenceQuoteSourceSchema,
    why_it_matters: z.string().trim().min(1).max(2_000),
  })
  .strict();

export const aiVerdictSchema = z
  .object({
    schemaVersion: z.literal(AI_VERDICT_SCHEMA_VERSION),
    bullshit_score: z.number().int().min(0).max(100),
    verdict: aiVerdictValueSchema,
    confidence: z.number().min(0).max(1),
    flags: z.array(verdictFlagSchema).max(50),
    evidence_quotes: z.array(evidenceQuoteSchema).max(50),
    recruiter_questions: z.array(z.string().trim().min(1).max(1_000)).max(25),
    recommendation: recommendationSchema,
    missing_info: z.array(z.string().trim().min(1).max(500)).max(50),
    deep_check_recommended: z.boolean(),
    safety_privacy_note: z.string().trim().min(1).max(2_000).optional(),
  })
  .strict()
  .superRefine((verdict, ctx) => {
    const quoteIds = new Set(verdict.evidence_quotes.map((quote) => quote.id));

    for (const flag of verdict.flags) {
      for (const quoteId of flag.evidence_quote_ids) {
        if (!quoteIds.has(quoteId)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["flags", verdict.flags.indexOf(flag), "evidence_quote_ids"],
            message: `Unknown evidence quote id: ${quoteId}`,
          });
        }
      }
    }
  });

export type AiVerdictValue = z.infer<typeof aiVerdictValueSchema>;
export type FlagSeverity = z.infer<typeof flagSeveritySchema>;
export type VerdictFlag = z.infer<typeof verdictFlagSchema>;
export type EvidenceQuote = z.infer<typeof evidenceQuoteSchema>;
export type Recommendation = z.infer<typeof recommendationSchema>;
export type AiVerdict = z.infer<typeof aiVerdictSchema>;

export type EvidenceQuoteGroundingFailure = {
  id: string;
  quote: string;
};

export type EvidenceQuoteGroundingResult = {
  ok: boolean;
  checked: number;
  missing: EvidenceQuoteGroundingFailure[];
};

export class EvidenceQuoteGroundingError extends Error {
  readonly name = "EvidenceQuoteGroundingError";
  readonly result: EvidenceQuoteGroundingResult;

  constructor(result: EvidenceQuoteGroundingResult) {
    super(`Evidence quote grounding failed for ${result.missing.length} quote(s).`);
    this.result = result;
  }
}

export function parseAiVerdict(input: unknown): AiVerdict {
  return aiVerdictSchema.parse(input);
}

export function assertEvidenceQuotesComeFromPage(
  verdict: AiVerdict,
  pageScan: PageScan,
): EvidenceQuoteGroundingResult {
  const pageTextSources = [
    pageScan.visibleText,
    pageScan.selectedText ?? "",
    ...pageScan.headings.map((heading) => heading.text),
  ];

  const missing = verdict.evidence_quotes
    .filter((evidenceQuote) => !pageTextSources.some((sourceText) => sourceText.includes(evidenceQuote.quote)))
    .map((evidenceQuote) => ({ id: evidenceQuote.id, quote: evidenceQuote.quote }));

  const result: EvidenceQuoteGroundingResult = {
    ok: missing.length === 0,
    checked: verdict.evidence_quotes.length,
    missing,
  };

  if (!result.ok) {
    throw new EvidenceQuoteGroundingError(result);
  }

  return result;
}
