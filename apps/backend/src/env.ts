export type AuthMode = "dev_header" | "none";

export interface Env {
  JOB_FIREWALL_DB?: D1Database;
  VERDICT_CACHE?: KVNamespace;
  AUTH_MODE?: AuthMode | string;
  DAILY_SCAN_LIMIT?: string;
}

export type QuotaStatus = {
  mode: "d1" | "dev_fallback";
  allowed: boolean;
  userId: string;
  limit: number;
  used: number;
  remaining: number;
  resetDate: string;
};

export type CacheStatus = {
  mode: "kv" | "unavailable";
  status: "hit" | "miss" | "stored" | "unavailable";
  key: string;
};
