import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { assertEvidenceQuotesComeFromPage, parseAiVerdict, parsePageScan } from "@job-firewall/schemas";
import {
  ProviderNotConfiguredError,
  buildVerdictPrompt,
  createAiAdapter,
  createMockVerdict,
} from "../src/index.js";

async function loadFixture(name: string) {
  const text = await readFile(new URL(`../../../../tests/fixtures/job-pages/${name}`, import.meta.url), "utf8");
  return parsePageScan(JSON.parse(text.replace(/^\uFEFF/u, "")) as unknown);
}

test("mock adapter classifies misleading direct-sales style text with grounded evidence", async () => {
  const pageScan = await loadFixture("direct-sales-page-scan.json");
  const adapter = createAiAdapter({ provider: "mock" });
  const result = await adapter.generateVerdict({ pageScan });

  assert.equal(result.provider, "mock");
  assert.equal(result.verdict.schemaVersion, "ai_verdict.v1");
  assert.equal(result.verdict.verdict, "direct_sales_fundraising_mlmish");
  assert.equal(result.verdict.recommendation, "skip");
  assert.ok(result.verdict.bullshit_score >= 70);
  assertEvidenceQuotesComeFromPage(result.verdict, pageScan);
});

test("mock adapter returns unknown for sparse posting", async () => {
  const pageScan = await loadFixture("sparse-page-scan.json");
  const verdict = createMockVerdict(pageScan);

  assert.equal(verdict.verdict, "unknown_insufficient_evidence");
  assert.equal(verdict.recommendation, "investigate");
  assert.deepEqual(verdict.missing_info, ["Company name", "Compensation range", "Employment type"]);
});

test("schema grounding guard rejects evidence quotes not present on current page", async () => {
  const pageScan = await loadFixture("sparse-page-scan.json");
  const verdict = parseAiVerdict({
    schemaVersion: "ai_verdict.v1",
    bullshit_score: 50,
    verdict: "unknown_insufficient_evidence",
    confidence: 0.4,
    flags: [
      {
        code: "bad_quote",
        severity: "medium",
        category: "test",
        explanation: "This intentionally references an ungrounded quote.",
        evidence_quote_ids: ["q_bad"],
      },
    ],
    evidence_quotes: [
      {
        id: "q_bad",
        quote: "This quote is not on the page.",
        source: "current_page",
        why_it_matters: "It should be rejected by the grounding guard.",
      },
    ],
    recruiter_questions: ["Can you provide more details?"],
    recommendation: "investigate",
    missing_info: ["Company name"],
    deep_check_recommended: true,
  });

  assert.throws(() => assertEvidenceQuotesComeFromPage(verdict, pageScan), /Evidence quote grounding failed/u);
});

test("provider adapters fail closed when API keys are not configured", () => {
  assert.throws(
    () => createAiAdapter({ provider: "openai-compatible", env: {}, fetch: async () => new Response("{}") }),
    ProviderNotConfiguredError,
  );
  assert.throws(
    () => createAiAdapter({ provider: "gemini", env: {}, fetch: async () => new Response("{}") }),
    ProviderNotConfiguredError,
  );
});

test("prompt requires current-page-only JSON with grounded evidence quotes", async () => {
  const pageScan = await loadFixture("direct-sales-page-scan.json");
  const prompt = buildVerdictPrompt(pageScan);
  const promptText = prompt.messages.map((message) => message.content).join("\n");

  assert.equal(prompt.responseFormat, "json_object");
  assert.match(promptText, /Use only the supplied page_scan\.v1/u);
  assert.match(promptText, /ai_verdict\.v1/u);
  assert.match(promptText, /exact substring/u);
  assert.match(promptText, /direct_sales_fundraising_mlmish/u);
  assert.match(promptText, /unknown_insufficient_evidence/u);
});



