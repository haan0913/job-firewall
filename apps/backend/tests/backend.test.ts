import assert from "node:assert/strict";
import test from "node:test";
import { app } from "../src/index.js";

const validPageScan = {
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
  contentHash: "sha256-backend-test-hash",
  timestamp: "2026-05-27T12:00:00.000Z",
};

test("GET /health returns status JSON", async () => {
  const res = await app.request("/health");
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), {
    status: "ok",
    service: "job-firewall-backend",
    version: "0.0.0",
  });
});

test("POST /v1/scan rejects invalid page_scan.v1 body", async () => {
  const res = await app.request(
    "/v1/scan",
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ schemaVersion: "page_scan.v1" }),
    },
    { AUTH_MODE: "none" },
  );

  assert.equal(res.status, 400);
  const body = (await res.json()) as { code: string; details: unknown[] };
  assert.equal(body.code, "invalid_page_scan");
  assert.ok(Array.isArray(body.details));
});

test("POST /v1/scan returns grounded mock ai_verdict.v1", async () => {
  const res = await app.request(
    "/v1/scan",
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(validPageScan),
    },
    { AUTH_MODE: "none", DAILY_SCAN_LIMIT: "3" },
  );

  assert.equal(res.status, 200);
  const body = (await res.json()) as {
    verdict: { schemaVersion: string; evidence_quotes: Array<{ quote: string }> };
    quota: { mode: string; allowed: boolean; remaining: number };
    cache: { mode: string; status: string };
  };

  assert.equal(body.verdict.schemaVersion, "ai_verdict.v1");
  assert.equal(body.verdict.evidence_quotes[0]?.quote, validPageScan.selectedText);
  assert.equal(body.quota.mode, "dev_fallback");
  assert.equal(body.quota.allowed, true);
  assert.equal(body.quota.remaining, 2);
  assert.equal(body.cache.mode, "unavailable");
  assert.equal(body.cache.status, "unavailable");
});
