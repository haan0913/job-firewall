import type { PageScan } from "@job-firewall/schemas";

export type VerdictPromptMessage = {
  role: "system" | "user";
  content: string;
};

export type VerdictPrompt = {
  messages: VerdictPromptMessage[];
  responseFormat: "json_object";
};

export function buildVerdictPrompt(pageScan: PageScan): VerdictPrompt {
  const pageScanJson = JSON.stringify(pageScan, null, 2);

  return {
    responseFormat: "json_object",
    messages: [
      {
        role: "system",
        content: [
          "You are Job Firewall, a cheap current-page-only job-posting risk classifier.",
          "Use only the supplied page_scan.v1 fields from the current page. Do not use outside knowledge, web search, employer reputation, or assumptions not supported by the page text.",
          "Return JSON only. The JSON must match schemaVersion ai_verdict.v1 exactly.",
          "Every evidence_quotes[].quote must be an exact substring from pageScan.visibleText, pageScan.selectedText, or pageScan.headings[].text.",
          "If the page text is too sparse, choose unknown_insufficient_evidence and explain what is missing.",
        ].join("\n"),
      },
      {
        role: "user",
        content: [
          "Classify the current page into one of these ai_verdict.v1 verdict values:",
          "- likely_legit_low_flags: normal posting with low risk signals in the supplied text.",
          "- fake_scam: likely fake scam, impersonation, upfront-fee, payment, wire/crypto, identity-document, or too-good-to-be-true fraud pattern in the supplied text.",
          "- real_company_misleading_role: likely real employer or recruiter, but the role appears materially misleading, vague, bait-and-switch, or inconsistent in the supplied text.",
          "- direct_sales_fundraising_mlmish: commission-only sales, fundraising canvassing, door-to-door, brand ambassador, MLM-ish, or contractor-heavy role disguised as standard employment.",
          "- ghost_low_roi: stale, reposted, generic, no hiring-team detail, low chance of action, or high-effort/low-information posting based only on the supplied text.",
          "- unknown_insufficient_evidence: not enough grounded current-page evidence to make a stronger call.",
          "",
          "Required output fields:",
          "schemaVersion, bullshit_score (0-100 integer), verdict, confidence (0-1), flags, evidence_quotes, recruiter_questions, recommendation (apply|skip|investigate), missing_info, deep_check_recommended, optional safety_privacy_note.",
          "Use concise explanations. Prefer investigate unless the supplied evidence clearly supports apply or skip.",
          "Do not include markdown or commentary outside the JSON object.",
          "",
          "pageScan:",
          pageScanJson,
        ].join("\n"),
      },
    ],
  };
}
