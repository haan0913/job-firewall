import type { AiVerdict, PageScan } from "@job-firewall/schemas";

export type AiProvider = "mock" | "openai-compatible" | "gemini";

export type AiAdapterEnv = Record<string, string | undefined>;

export type GenerateVerdictInput = {
  pageScan: PageScan;
  requestId?: string;
};

export type GenerateVerdictResult = {
  verdict: AiVerdict;
  provider: AiProvider;
  model: string;
  rawResponse?: unknown;
};

export interface AiVerdictAdapter {
  readonly provider: AiProvider;
  readonly model: string;
  generateVerdict(input: GenerateVerdictInput): Promise<GenerateVerdictResult>;
}

export type FetchLike = (input: string | URL | Request, init?: RequestInit) => Promise<Response>;

export type MockAdapterConfig = {
  provider?: "mock";
};

export type OpenAiCompatibleAdapterConfig = {
  provider: "openai-compatible";
  model?: string;
  apiKey?: string;
  apiKeyEnvName?: string;
  baseUrl?: string;
  env?: AiAdapterEnv;
  fetch?: FetchLike;
};

export type GeminiAdapterConfig = {
  provider: "gemini";
  model?: string;
  apiKey?: string;
  apiKeyEnvName?: string;
  baseUrl?: string;
  env?: AiAdapterEnv;
  fetch?: FetchLike;
};

export type AiAdapterConfig =
  | MockAdapterConfig
  | OpenAiCompatibleAdapterConfig
  | GeminiAdapterConfig;
