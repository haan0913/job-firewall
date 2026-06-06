import type { AiVerdict, PageScan } from "@job-firewall/schemas";
import { assertEvidenceQuotesComeFromPage, parseAiVerdict } from "@job-firewall/schemas";
import type { AiVerdictAdapter, GenerateVerdictInput, GenerateVerdictResult } from "./types.js";

function firstGroundedQuote(pageScan: PageScan): string {
  const candidates = [
    pageScan.selectedText,
    ...pageScan.visibleText
      .split(/(?<=[.!?])\s+/u)
      .map((part) => part.trim())
      .filter(Boolean),
    pageScan.headings[0]?.text,
    pageScan.visibleText.trim(),
  ];

  const quote = candidates.find((candidate): candidate is string => Boolean(candidate?.trim()));
  if (!quote) {
    return pageScan.visibleText.slice(0, 120);
  }

  return quote.length > 220 ? quote.slice(0, 220).trim() : quote;
}

function pageText(pageScan: PageScan): string {
  return `${pageScan.title}\n${pageScan.visibleText}`.toLowerCase();
}

function hasDirectSalesSignals(text: string): boolean {
  return /commission only|uncapped commission|unlimited earning|door[- ]to[- ]door|field marketing|brand ambassador|fundraising|canvass|1099|independent contractor|be your own boss|entrepreneurial/u.test(text);
}

function hasScamSignals(text: string): boolean {
  return /upfront fee|wire transfer|crypto|bitcoin|gift card|processing fee|send money|bank account|ssn|social security|identity document|passport|too good to be true/u.test(text);
}

function hasMisleadingSignals(text: string): boolean {
  return /entry[- ]level management|management trainee|marketing role|not a desk job|sports minded|competitive team environment|rapid advancement|no experience necessary/u.test(text);
}

function isSparseUnknown(pageScan: PageScan): boolean {
  const missingCoreFields = [pageScan.detected.company, pageScan.detected.pay, pageScan.detected.employmentType].filter((field) => !field).length;
  return pageScan.visibleText.length < 120 && missingCoreFields >= 2;
}

function hasGhostSignals(text: string, pageScan: PageScan): boolean {
  const missingCoreFields = [pageScan.detected.company, pageScan.detected.pay, pageScan.detected.employmentType].filter(
    (field) => !field,
  ).length;

  return missingCoreFields >= 2 || /evergreen|talent community|always hiring|pipeline|future openings/u.test(text);
}

function detectScore(pageScan: PageScan): number {
  const text = pageText(pageScan);
  let score = 35;

  if (pageScan.detected.pay) score -= 10;
  if (pageScan.detected.company) score -= 5;
  if (pageScan.detected.employmentType) score -= 5;
  if (hasScamSignals(text)) score += 45;
  if (hasDirectSalesSignals(text)) score += 35;
  if (hasMisleadingSignals(text)) score += 20;
  if (hasGhostSignals(text, pageScan)) score += 15;
  if (/salary|base pay|benefits|full-time|remote/u.test(text)) score -= 5;

  return Math.max(0, Math.min(100, score));
}

function recommendationForScore(score: number): AiVerdict["recommendation"] {
  if (score >= 70) return "skip";
  if (score >= 30) return "investigate";
  return "apply";
}

function verdictForScan(pageScan: PageScan, score: number): AiVerdict["verdict"] {
  const text = pageText(pageScan);

  if (isSparseUnknown(pageScan)) return "unknown_insufficient_evidence";
  if (hasScamSignals(text) && score >= 70) return "fake_scam";
  if (hasDirectSalesSignals(text) && score >= 55) return "direct_sales_fundraising_mlmish";
  if (hasMisleadingSignals(text) && score >= 50) return "real_company_misleading_role";
  if (hasGhostSignals(text, pageScan) && score >= 45) return "ghost_low_roi";
  if (score >= 35) return "unknown_insufficient_evidence";
  return "likely_legit_low_flags";
}

function flagForVerdict(verdict: AiVerdict["verdict"], score: number): AiVerdict["flags"][number] {
  const severity = score >= 70 ? "high" : score >= 35 ? "medium" : "low";

  switch (verdict) {
    case "fake_scam":
      return {
        code: "mock_scam_language",
        severity,
        category: "fraud_risk",
        explanation: "Current-page text contains scam-like payment, identity, or too-good-to-be-true language.",
        evidence_quote_ids: ["q_current_page_1"],
      };
    case "direct_sales_fundraising_mlmish":
      return {
        code: "mock_direct_sales_or_mlmish_language",
        severity,
        category: "role_quality",
        explanation: "Current-page text resembles commission-heavy direct sales, fundraising, contractor, or MLM-ish recruiting copy.",
        evidence_quote_ids: ["q_current_page_1"],
      };
    case "real_company_misleading_role":
      return {
        code: "mock_misleading_role_language",
        severity,
        category: "role_clarity",
        explanation: "Current-page text suggests the advertised role may not match a straightforward job title or duties.",
        evidence_quote_ids: ["q_current_page_1"],
      };
    case "ghost_low_roi":
      return {
        code: "mock_sparse_or_low_roi_posting",
        severity,
        category: "posting_quality",
        explanation: "Current-page text is sparse, evergreen, or missing core details that make the posting lower ROI.",
        evidence_quote_ids: ["q_current_page_1"],
      };
    case "unknown_insufficient_evidence":
      return {
        code: "mock_insufficient_current_page_evidence",
        severity,
        category: "insufficient_evidence",
        explanation: "The current-page-only scan lacks enough grounded information for a stronger verdict.",
        evidence_quote_ids: ["q_current_page_1"],
      };
    case "likely_legit_low_flags":
      return {
        code: "mock_low_flags_current_page",
        severity,
        category: "low_risk",
        explanation: "Current-page text includes enough normal job details and no strong mock risk signals.",
        evidence_quote_ids: ["q_current_page_1"],
      };
  }
}

export function createMockVerdict(pageScan: PageScan): AiVerdict {
  const quote = firstGroundedQuote(pageScan);
  const score = detectScore(pageScan);
  const verdictValue = verdictForScan(pageScan, score);

  const verdictInput = {
    schemaVersion: "ai_verdict.v1",
    bullshit_score: score,
    verdict: verdictValue,
    confidence: verdictValue === "unknown_insufficient_evidence" ? 0.48 : 0.68,
    flags: [flagForVerdict(verdictValue, score)],
    evidence_quotes: [
      {
        id: "q_current_page_1",
        quote,
        source: "current_page",
        why_it_matters: "This quote proves the mock verdict is grounded in text supplied by the current page scan.",
      },
    ],
    recruiter_questions: [
      "Can you confirm the employer, compensation range, employment type, and hiring team before I share sensitive personal documents?",
    ],
    recommendation: recommendationForScore(score),
    missing_info: [
      ...(!pageScan.detected.company ? ["Company name"] : []),
      ...(!pageScan.detected.pay ? ["Compensation range"] : []),
      ...(!pageScan.detected.employmentType ? ["Employment type"] : []),
    ],
    deep_check_recommended: score >= 35,
    safety_privacy_note:
      "Mock verdict only: do not send SSN, banking data, or identity documents until the employer is independently verified.",
  } satisfies AiVerdict;

  const verdict = parseAiVerdict(verdictInput);
  assertEvidenceQuotesComeFromPage(verdict, pageScan);
  return verdict;
}

export class MockVerdictAdapter implements AiVerdictAdapter {
  readonly provider = "mock" as const;
  readonly model = "local-mock-v1";

  async generateVerdict(input: GenerateVerdictInput): Promise<GenerateVerdictResult> {
    return {
      verdict: createMockVerdict(input.pageScan),
      provider: this.provider,
      model: this.model,
    };
  }
}

