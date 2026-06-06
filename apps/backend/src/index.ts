import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { ZodError } from "zod";
import { parseAiVerdict, parsePageScan } from "@job-firewall/schemas";
import type { AiVerdict, PageScan } from "@job-firewall/schemas";
import type { CacheStatus, Env, QuotaStatus } from "./env.js";
import { createMockVerdict } from "./mockVerdict.js";

const DEFAULT_DAILY_SCAN_LIMIT = 25;
const CACHE_TTL_SECONDS = 60 * 60 * 24;

type HonoEnv = {
  Bindings: Env;
};

type ScanResponse = {
  verdict: AiVerdict;
  quota: QuotaStatus;
  cache: CacheStatus;
};

function jsonError(status: number, code: string, message: string, details?: unknown) {
  return { status, code, message, details };
}

function dailyScanLimit(env: Env): number {
  const configured = Number.parseInt(env.DAILY_SCAN_LIMIT ?? "", 10);
  return Number.isFinite(configured) && configured >= 0 ? configured : DEFAULT_DAILY_SCAN_LIMIT;
}

function todayUtc(): string {
  return new Date().toISOString().slice(0, 10);
}

function scanEventId(): string {
  return `scan_${Date.now()}_${crypto.randomUUID()}`;
}

function ledgerId(userId: string, quotaDate: string): string {
  return `${userId}:${quotaDate}`;
}

function requireDevUser(headers: Headers, env: Env): string {
  if (env.AUTH_MODE === "none") {
    return "local-test-user";
  }

  const userId = headers.get("x-job-firewall-dev-user")?.trim();
  if (!userId) {
    throw new HTTPException(401, {
      message:
        "Missing x-job-firewall-dev-user header. Set AUTH_MODE=none only for local tests; real auth belongs behind the future Auth worker seam.",
    });
  }

  return userId.slice(0, 180);
}

async function checkQuota(env: Env, userId: string, pageScan: PageScan, cacheStatus: CacheStatus["status"]): Promise<QuotaStatus> {
  const limit = dailyScanLimit(env);
  const quotaDate = todayUtc();

  if (!env.JOB_FIREWALL_DB) {
    return {
      mode: "dev_fallback",
      allowed: limit > 0,
      userId,
      limit,
      used: limit > 0 ? 1 : 0,
      remaining: Math.max(0, limit - 1),
      resetDate: quotaDate,
    };
  }

  const db = env.JOB_FIREWALL_DB;

  await db
    .prepare(
      `INSERT OR IGNORE INTO users (id, auth_provider, provider_subject)
       VALUES (?, 'dev_header', ?)`,
    )
    .bind(userId, userId)
    .run();

  const current = await db
    .prepare(`SELECT scans_used AS scansUsed FROM quota_ledger WHERE user_id = ? AND quota_date = ?`)
    .bind(userId, quotaDate)
    .first<{ scansUsed: number }>();

  const currentUsed = current?.scansUsed ?? 0;
  if (currentUsed >= limit) {
    return {
      mode: "d1",
      allowed: false,
      userId,
      limit,
      used: currentUsed,
      remaining: 0,
      resetDate: quotaDate,
    };
  }

  const nextUsed = currentUsed + 1;
  await db
    .prepare(
      `INSERT INTO quota_ledger (id, user_id, quota_date, scans_used, scan_limit)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(user_id, quota_date) DO UPDATE SET
         scans_used = excluded.scans_used,
         scan_limit = excluded.scan_limit,
         updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')`,
    )
    .bind(ledgerId(userId, quotaDate), userId, quotaDate, nextUsed, limit)
    .run();

  await db
    .prepare(
      `INSERT INTO scan_events (id, user_id, content_hash, url, verdict_cache_key, cache_status)
       VALUES (?, ?, ?, ?, ?, ?)`,
    )
    .bind(scanEventId(), userId, pageScan.contentHash, pageScan.url, `verdict:${pageScan.contentHash}`, cacheStatus)
    .run();

  return {
    mode: "d1",
    allowed: true,
    userId,
    limit,
    used: nextUsed,
    remaining: Math.max(0, limit - nextUsed),
    resetDate: quotaDate,
  };
}

async function getCachedVerdict(env: Env, contentHash: string): Promise<{ verdict?: AiVerdict; cache: CacheStatus }> {
  const key = `verdict:${contentHash}`;

  if (!env.VERDICT_CACHE) {
    return { cache: { mode: "unavailable", status: "unavailable", key } };
  }

  const rawCached = await env.VERDICT_CACHE.get(key, "json");
  if (!rawCached) {
    return { cache: { mode: "kv", status: "miss", key } };
  }

  return {
    verdict: parseAiVerdict(rawCached),
    cache: { mode: "kv", status: "hit", key },
  };
}

async function storeCachedVerdict(env: Env, pageScan: PageScan, verdict: AiVerdict, cache: CacheStatus): Promise<CacheStatus> {
  if (!env.VERDICT_CACHE || cache.status === "hit") {
    return cache;
  }

  await env.VERDICT_CACHE.put(cache.key, JSON.stringify(verdict), { expirationTtl: CACHE_TTL_SECONDS });

  if (env.JOB_FIREWALL_DB) {
    await env.JOB_FIREWALL_DB.prepare(
      `INSERT INTO verdict_cache_index (content_hash, cache_key, schema_version, verdict, bullshit_score, expires_at)
       VALUES (?, ?, ?, ?, ?, datetime('now', '+1 day'))
       ON CONFLICT(content_hash) DO UPDATE SET
         cache_key = excluded.cache_key,
         schema_version = excluded.schema_version,
         verdict = excluded.verdict,
         bullshit_score = excluded.bullshit_score,
         expires_at = excluded.expires_at`,
    )
      .bind(pageScan.contentHash, cache.key, verdict.schemaVersion, verdict.verdict, verdict.bullshit_score)
      .run();
  }

  return { ...cache, status: "stored" };
}

export const app = new Hono<HonoEnv>();

app.get("/health", (c) => {
  return c.json({
    status: "ok",
    service: "job-firewall-backend",
    version: "0.0.0",
  });
});

app.post("/v1/scan", async (c) => {
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json(jsonError(400, "invalid_json", "Request body must be valid JSON."), 400);
  }

  let pageScan: PageScan;
  try {
    pageScan = parsePageScan(body);
  } catch (error) {
    if (error instanceof ZodError) {
      return c.json(jsonError(400, "invalid_page_scan", "Request body does not match page_scan.v1.", error.issues), 400);
    }
    throw error;
  }

  const userId = requireDevUser(c.req.raw.headers, c.env);
  const cached = await getCachedVerdict(c.env, pageScan.contentHash);
  const quota = await checkQuota(c.env, userId, pageScan, cached.cache.status);

  if (!quota.allowed) {
    return c.json(jsonError(429, "quota_exceeded", "Daily scan quota exhausted.", quota), 429);
  }

  const verdict = cached.verdict ?? createMockVerdict(pageScan);
  const cache = cached.verdict ? cached.cache : await storeCachedVerdict(c.env, pageScan, verdict, cached.cache);

  const response: ScanResponse = { verdict, quota, cache };
  return c.json(response);
});

app.onError((error, c) => {
  if (error instanceof HTTPException) {
    return c.json(jsonError(error.status, "request_error", error.message), error.status);
  }

  console.error(error);
  return c.json(jsonError(500, "internal_error", "Unexpected backend error."), 500);
});

export default app;
