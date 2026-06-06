import type { AiVerdict, PageScan } from "@job-firewall/schemas";
import {
  assertEvidenceQuotesComeFromPage,
  parseAiVerdict,
} from "@job-firewall/schemas";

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

function detectScore(pageScan: PageScan): number {
  const text = `${pageScan.title}\n${pageScan.visibleText}`.toLowerCase();
  let score = 35;

  if (pageScan.detected.pay) score -= 10;
  if (pageScan.detected.company) score -= 5;
  if (/commission only|unlimited earning|be your own boss|upfront fee|wire transfer|crypto/u.test(text)) {
    score += 30;
  }
  if (/urgent|immediate start|no experience necessary/u.test(text)) {
    score += 10;
  }
  if (/salary|base pay|benefits|full-time|remote/u.test(text)) {
    score -= 5;
  }

  return Math.max(0, Math.min(100, score));
}

function recommendationForScore(score: number): AiVerdict["recommendation"] {
  if (score >= 70) return "skip";
  if (score >= 35) return "investigate";
  return "apply";
}

function verdictForScore(score: number): AiVerdict["verdict"] {
  if (score >= 80) return "fake_scam";
  if (score >= 55) return "ghost_low_roi";
  if (score >= 35) return "unknown_insufficient_evidence";
  return "likely_legit_low_flags";
}

export function createMockVerdict(pageScan: PageScan): AiVerdict {
  const quote = firstGroundedQuote(pageScan);
  const score = detectScore(pageScan);
  const evidenceId = "q_current_page_1";

  const verdictInput = {
    schemaVersion: "ai_verdict.v1",
    bullshit_score: score,
    verdict: verdictForScore(score),
    confidence: 0.64,
    flags: [
      {
        code: score >= 55 ? "mock_high_risk_language" : "mock_low_cost_page_scan",
        severity: score >= 70 ? "high" : score >= 35 ? "medium" : "low",
        category: "mock_analysis",
        explanation:
          "Local mock analysis only. It checks the current page contract, cache/quota path, and quote grounding without calling any AI provider.",
        evidence_quote_ids: [evidenceId],
      },
    ],
    evidence_quotes: [
      {
        id: evidenceId,
        quote,
        source: "current_page",
        why_it_matters: "This quote proves the mock verdict is grounded in text supplied by the current page scan.",
      },
    ],
    recruiter_questions: [
      "Can you confirm the employer, compensation range, and hiring team before I share sensitive personal documents?",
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
