import assert from "node:assert/strict";
import test from "node:test";
import { z } from "zod";
import {
  EvidenceQuoteGroundingError,
  assertEvidenceQuotesComeFromPage,
  parseAiVerdict,
  parsePageScan,
  type AiVerdict,
  type PageScan,
} from "../src/index.js";

const validPageScanInput = {
  schemaVersion: "page_scan.v1",
  url: "https://example.com/jobs/account-executive",
  title: "Account Executive - ExampleCo",
  selectedText: "Base salary listed at $70,000 plus commission.",
  visibleText:
    "ExampleCo is hiring an Account Executive. Base salary listed at $70,000 plus commission. This is a remote full-time role.",
  headings: [{ level: 1, text: "Account Executive" }],
  detected: {
    jobTitle: "Account Executive",
    company: "ExampleCo",
    pay: "$70,000 plus commission",
    location: "Remote",
    employmentType: "Full-time",
    sourcePlatform: "Example Jobs",
  },
  contentHash: "sha256-test-hash",
  timestamp: "2026-05-27T12:00:00.000Z",
};

const validAiVerdictInput = {
  schemaVersion: "ai_verdict.v1",
  bullshit_score: 18,
  verdict: "likely_legit_low_flags",
  confidence: 0.82,
  flags: [
    {
      code: "clear_pay_range",
      severity: "low",
      category: "compensation",
      explanation: "The posting names a specific base salary and commission structure.",
      evidence_quote_ids: ["q1"],
    },
  ],
  evidence_quotes: [
    {
      id: "q1",
      quote: "Base salary listed at $70,000 plus commission.",
      source: "current_page",
      why_it_matters: "Specific compensation language lowers ambiguity.",
    },
  ],
  recruiter_questions: ["What is the commission ramp for the first quarter?"],
  recommendation: "apply",
  missing_info: ["Hiring manager name"],
  deep_check_recommended: false,
  safety_privacy_note: "Do not send sensitive personal documents until employer identity is verified.",
};

test("parses valid page_scan.v1 and ai_verdict.v1 payloads", () => {
  const pageScan = parsePageScan(validPageScanInput);
  const verdict = parseAiVerdict(validAiVerdictInput);

  assert.equal(pageScan.schemaVersion, "page_scan.v1");
  assert.equal(verdict.schemaVersion, "ai_verdict.v1");
  assert.equal(verdict.bullshit_score, 18);
});

test("rejects invalid bullshit_score", () => {
  assert.throws(
    () => parseAiVerdict({ ...validAiVerdictInput, bullshit_score: 101 }),
    z.ZodError,
  );
});

test("throws typed error when an evidence quote is not grounded in page text", () => {
  const pageScan = parsePageScan(validPageScanInput) as PageScan;
  const verdict = parseAiVerdict({
    ...validAiVerdictInput,
    evidence_quotes: [
      {
        id: "q1",
        quote: "This sentence does not appear on the page.",
        source: "current_page",
        why_it_matters: "It should fail quote grounding.",
      },
    ],
  }) as AiVerdict;

  assert.throws(
    () => assertEvidenceQuotesComeFromPage(verdict, pageScan),
    (error: unknown) => {
      assert.ok(error instanceof EvidenceQuoteGroundingError);
      assert.equal(error.result.ok, false);
      assert.equal(error.result.checked, 1);
      assert.deepEqual(error.result.missing, [
        { id: "q1", quote: "This sentence does not appear on the page." },
      ]);
      return true;
    },
  );
});
