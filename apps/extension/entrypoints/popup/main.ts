import { browser } from "wxt/browser";
import {
  assertEvidenceQuotesComeFromPage,
  parseAiVerdict,
  parsePageScan,
  type AiVerdict,
  type DetectedJobFields,
  type EvidenceQuote,
  type PageScan,
  type VerdictFlag,
} from "@job-firewall/schemas";
import "./style.css";

type HeadingSnapshot = {
  level: 1 | 2 | 3 | 4 | 5 | 6;
  text: string;
};

type PageSnapshot = {
  url: string;
  title: string;
  selectedText?: string;
  visibleText: string;
  headings: HeadingSnapshot[];
  detected: DetectedJobFields;
};

const VISIBLE_TEXT_CAP = 55_000;
const SELECTED_TEXT_CAP = 20_000;
const HEADING_CAP = 500;
const QUOTE_CAP = 220;

const scanButton = requireElement<HTMLButtonElement>("scan");
const statusEl = requireElement<HTMLParagraphElement>("status");
const resultEl = requireElement<HTMLElement>("result");
const scoreEl = requireElement<HTMLElement>("score");
const verdictEl = requireElement<HTMLElement>("verdict");
const recommendationEl = requireElement<HTMLElement>("recommendation");
const detectedEl = requireElement<HTMLDListElement>("detected");
const flagsEl = requireElement<HTMLUListElement>("flags");
const quotesEl = requireElement<HTMLUListElement>("quotes");
const questionsEl = requireElement<HTMLUListElement>("questions");

scanButton.addEventListener("click", () => {
  void scanActiveTab();
});

async function scanActiveTab(): Promise<void> {
  scanButton.disabled = true;
  setStatus("Scanning the active tab only...");

  try {
    const tab = await getActiveTab();
    if (tab.id === undefined) {
      throw new Error("No active tab id was available.");
    }

    const snapshot = await runActiveTabExtraction(tab.id);
    const pageScan = parsePageScan({
      schemaVersion: "page_scan.v1",
      ...snapshot,
      title: snapshot.title || "Untitled page",
      contentHash: await sha256Hex(snapshot.visibleText),
      timestamp: new Date().toISOString(),
    });

    const verdict = buildMockVerdict(pageScan);
    parseAiVerdict(verdict);
    assertEvidenceQuotesComeFromPage(verdict, pageScan);

    renderResult(pageScan, verdict);
    setStatus(`Validated ${pageScan.schemaVersion} and mock ${verdict.schemaVersion}. No backend called.`);
  } catch (error) {
    resultEl.hidden = true;
    setStatus(error instanceof Error ? error.message : "Scan failed for an unknown reason.");
  } finally {
    scanButton.disabled = false;
  }
}

async function getActiveTab(): Promise<{ id?: number; url?: string }> {
  const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
  if (!tab) {
    throw new Error("Open a tab with a job page before scanning.");
  }

  if (!tab.url || tab.url.startsWith("chrome://") || tab.url.startsWith("edge://")) {
    throw new Error("Chrome internal pages cannot be scanned. Open a public job page first.");
  }

  return tab;
}

async function runActiveTabExtraction(tabId: number): Promise<PageSnapshot> {
  const rawResults = (await browser.scripting.executeScript({
    target: { tabId },
    func: extractPageSnapshot,
    args: [VISIBLE_TEXT_CAP, SELECTED_TEXT_CAP, HEADING_CAP],
  })) as Array<{ result?: PageSnapshot }>;

  const snapshot = rawResults[0]?.result;
  if (!snapshot) {
    throw new Error("The active page did not return scan data.");
  }

  return snapshot;
}

function extractPageSnapshot(
  visibleCap: number,
  selectedCap: number,
  headingCap: number,
): PageSnapshot {
  const normalize = (value: string): string => value.replace(/\s+/g, " ").trim();
  const cap = (value: string, maxLength: number): string => normalize(value).slice(0, maxLength).trim();
  const text = cap(document.body?.innerText || document.title || window.location.href, visibleCap);
  const selected = cap(window.getSelection()?.toString() || "", selectedCap);
  const headings = Array.from(document.querySelectorAll("h1,h2,h3,h4,h5,h6"))
    .map((node): HeadingSnapshot | undefined => {
      const textContent = cap(node.textContent || "", headingCap);
      if (!textContent) {
        return undefined;
      }

      const level = Number(node.tagName.substring(1)) as HeadingSnapshot["level"];
      return { level, text: textContent };
    })
    .filter((heading): heading is HeadingSnapshot => Boolean(heading))
    .slice(0, 200);

  const host = window.location.hostname.toLowerCase();
  const title = cap(document.title || headings[0]?.text || "Untitled page", 1_000);
  const sourcePlatform = detectSourcePlatform(host);
  const detected: DetectedJobFields = removeEmpty({
    jobTitle: headings.find((heading) => heading.level === 1)?.text || inferJobTitle(title),
    company: inferCompany(text, title),
    pay: inferPay(text),
    location: inferLabeledValue(text, ["location", "work location", "job location"]),
    employmentType: inferEmploymentType(text),
    sourcePlatform,
  });

  return {
    url: window.location.href,
    title,
    selectedText: selected || undefined,
    visibleText: text || title || window.location.href,
    headings,
    detected,
  };

  function detectSourcePlatform(hostname: string): string | undefined {
    if (hostname.includes("linkedin")) return "LinkedIn";
    if (hostname.includes("indeed")) return "Indeed";
    if (hostname.includes("greenhouse")) return "Greenhouse";
    if (hostname.includes("lever.co")) return "Lever";
    if (hostname.includes("workday")) return "Workday";
    if (hostname.includes("ziprecruiter")) return "ZipRecruiter";
    if (hostname.includes("wellfound")) return "Wellfound";
    return hostname.replace(/^www\./, "") || undefined;
  }

  function inferJobTitle(pageTitle: string): string | undefined {
    const beforeSeparator = pageTitle.split(/\s[-|–—]\s/)[0];
    return beforeSeparator ? cap(beforeSeparator, 1_000) : undefined;
  }

  function inferCompany(pageText: string, pageTitle: string): string | undefined {
    const labeled = inferLabeledValue(pageText, ["company", "employer", "organization"]);
    if (labeled) return labeled;

    const segments = pageTitle.split(/\s[-|–—]\s/).map((segment) => cap(segment, 120));
    return segments.length > 1 ? segments[segments.length - 1] : undefined;
  }

  function inferPay(pageText: string): string | undefined {
    const match = pageText.match(/(?:\$|USD\s*)\d[\d,.]*(?:\s?(?:-|to|–|—)\s?(?:\$|USD\s*)?\d[\d,.]*)?\s?(?:\/|per\s)?(?:hour|hr|year|yr|annually|annual|month|mo)?/i);
    return match ? cap(match[0], 1_000) : undefined;
  }

  function inferEmploymentType(pageText: string): string | undefined {
    const match = pageText.match(/\b(full[-\s]?time|part[-\s]?time|contract|contractor|temporary|temp|internship|intern|seasonal|freelance)\b/i);
    return match ? cap(match[0], 1_000) : undefined;
  }

  function inferLabeledValue(pageText: string, labels: string[]): string | undefined {
    for (const label of labels) {
      const pattern = new RegExp(`${label}\\s*[:\u2013\u2014-]\\s*([^|•\\n]{2,120})`, "i");
      const match = pageText.match(pattern);
      if (match?.[1]) {
        return cap(match[1], 1_000);
      }
    }

    return undefined;
  }

  function removeEmpty(fields: DetectedJobFields): DetectedJobFields {
    return Object.fromEntries(
      Object.entries(fields).filter(([, value]) => typeof value === "string" && value.trim().length > 0),
    ) as DetectedJobFields;
  }
}

async function sha256Hex(input: string): Promise<string> {
  if (globalThis.crypto?.subtle) {
    const bytes = new TextEncoder().encode(input);
    const digest = await globalThis.crypto.subtle.digest("SHA-256", bytes);
    return Array.from(new Uint8Array(digest))
      .map((byte) => byte.toString(16).padStart(2, "0"))
      .join("");
  }

  let hash = 0;
  for (let index = 0; index < input.length; index += 1) {
    hash = (Math.imul(31, hash) + input.charCodeAt(index)) | 0;
  }
  return `fallback-${Math.abs(hash).toString(16)}`;
}

function buildMockVerdict(pageScan: PageScan): AiVerdict {
  const text = pageScan.visibleText.toLowerCase();
  const evidenceQuotes = collectEvidenceQuotes(pageScan);
  const flags: VerdictFlag[] = [];
  const primaryQuoteId = evidenceQuotes[0]?.id ?? "q1";

  if (!pageScan.detected.pay) {
    flags.push({
      code: "missing_pay",
      severity: "medium",
      category: "Compensation clarity",
      explanation: "No obvious compensation range was detected on the current page.",
      evidence_quote_ids: [primaryQuoteId],
    });
  }

  if (/urgent|immediate start|unlimited earning|be your own boss|no experience needed/i.test(pageScan.visibleText)) {
    flags.push({
      code: "hype_language",
      severity: "medium",
      category: "Pressure or hype",
      explanation: "The page uses language often seen in low-quality or high-pressure postings.",
      evidence_quote_ids: [primaryQuoteId],
    });
  }

  if (!pageScan.detected.company) {
    flags.push({
      code: "unclear_company",
      severity: "low",
      category: "Employer identity",
      explanation: "The employer name was not obvious from the page title or visible labels.",
      evidence_quote_ids: [primaryQuoteId],
    });
  }

  if (/commission only|1099|door to door|fundraising|multi-level|mlm/i.test(pageScan.visibleText)) {
    flags.push({
      code: "possible_direct_sales_or_mlmish",
      severity: "high",
      category: "Role model clarity",
      explanation: "The page contains terms that may indicate commission-heavy direct sales, fundraising, or MLM-like work.",
      evidence_quote_ids: [primaryQuoteId],
    });
  }

  if (flags.length === 0) {
    flags.push({
      code: "basic_scan_low_flags",
      severity: "low",
      category: "Mock scan",
      explanation: "This local-only mock scan found enough basic page information to proceed cautiously.",
      evidence_quote_ids: [primaryQuoteId],
    });
  }

  const score = Math.min(
    100,
    flags.reduce((total, flag) => total + (flag.severity === "high" ? 35 : flag.severity === "medium" ? 22 : 10), 0),
  );
  const hasDirectSalesSignals = flags.some((flag) => flag.code === "possible_direct_sales_or_mlmish");
  const hasSparseInfo = flags.some((flag) => flag.code === "missing_pay" || flag.code === "unclear_company");

  return {
    schemaVersion: "ai_verdict.v1",
    bullshit_score: score,
    verdict: hasDirectSalesSignals
      ? "direct_sales_fundraising_mlmish"
      : score >= 60
        ? "ghost_low_roi"
        : hasSparseInfo
          ? "unknown_insufficient_evidence"
          : "likely_legit_low_flags",
    confidence: text.length > 2_000 ? 0.72 : 0.55,
    flags: flags.slice(0, 5),
    evidence_quotes: evidenceQuotes,
    recruiter_questions: [
      "What is the compensation range, including base pay versus variable pay?",
      "Who is the direct employer and who will manage this role?",
      "What are the first 30 days of work expected to look like?",
    ],
    recommendation: score >= 55 ? "investigate" : "apply",
    missing_info: [
      ...(!pageScan.detected.pay ? ["Compensation range"] : []),
      ...(!pageScan.detected.company ? ["Clear employer name"] : []),
      ...(!pageScan.detected.location ? ["Location or remote policy"] : []),
    ],
    deep_check_recommended: score >= 45,
    safety_privacy_note: "Mock result only. The extension scanned the active tab after your click and did not call a backend.",
  };
}

function collectEvidenceQuotes(pageScan: PageScan): EvidenceQuote[] {
  const preferredSources = [
    pageScan.selectedText,
    pageScan.headings[0]?.text,
    findSentence(pageScan.visibleText, /\$|salary|pay|compensation|commission|urgent|hiring|remote|full[-\s]?time/i),
    firstWords(pageScan.visibleText, QUOTE_CAP),
  ];

  const quotes = preferredSources
    .filter((quote): quote is string => Boolean(quote && quote.trim()))
    .map((quote) => quote.trim().slice(0, QUOTE_CAP).trim())
    .filter((quote, index, array) => array.indexOf(quote) === index)
    .slice(0, 3);

  return (quotes.length > 0 ? quotes : [pageScan.visibleText.slice(0, QUOTE_CAP).trim()]).map((quote, index) => ({
    id: `q${index + 1}`,
    quote,
    source: "current_page",
    why_it_matters: "This text came from the active page and grounds the local mock verdict.",
  }));
}

function findSentence(text: string, pattern: RegExp): string | undefined {
  return text
    .split(/(?<=[.!?])\s+/)
    .map((sentence) => sentence.trim())
    .find((sentence) => pattern.test(sentence));
}

function firstWords(text: string, maxLength: number): string {
  const clipped = text.slice(0, maxLength);
  const lastSpace = clipped.lastIndexOf(" ");
  return lastSpace > 80 ? clipped.slice(0, lastSpace) : clipped;
}

function renderResult(pageScan: PageScan, verdict: AiVerdict): void {
  resultEl.hidden = false;
  scoreEl.textContent = String(verdict.bullshit_score);
  verdictEl.textContent = humanize(verdict.verdict);
  recommendationEl.textContent = `${humanize(verdict.recommendation)}${verdict.deep_check_recommended ? " — deep check recommended" : ""}`;

  replaceChildren(
    detectedEl,
    Object.entries(pageScan.detected).map(([key, value]) => {
      const fragment = document.createDocumentFragment();
      const term = document.createElement("dt");
      term.textContent = humanize(key);
      const description = document.createElement("dd");
      description.textContent = value;
      fragment.append(term, description);
      return fragment;
    }),
  );

  replaceChildren(
    flagsEl,
    verdict.flags.map((flag) => listItem(`${flag.severity.toUpperCase()}: ${flag.category} — ${flag.explanation}`)),
  );

  replaceChildren(
    quotesEl,
    verdict.evidence_quotes.map((quote) => {
      const item = listItem(`“${quote.quote}”`);
      item.className = "quote";
      return item;
    }),
  );

  replaceChildren(questionsEl, verdict.recruiter_questions.map((question) => listItem(question)));
}

function listItem(text: string): HTMLLIElement {
  const item = document.createElement("li");
  item.textContent = text;
  return item;
}

function replaceChildren(parent: HTMLElement, children: Node[]): void {
  parent.replaceChildren(...children);
}

function setStatus(message: string): void {
  statusEl.textContent = message;
}

function humanize(value: string): string {
  return value.replace(/[_-]+/g, " ").replace(/\b\w/g, (char) => char.toUpperCase());
}

function requireElement<T extends HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (!element) {
    throw new Error(`Missing popup element: ${id}`);
  }
  return element as T;
}
