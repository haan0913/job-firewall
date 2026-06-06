import { assertEvidenceQuotesComeFromPage, parseAiVerdict } from "@job-firewall/schemas";
import { buildVerdictPrompt } from "./prompt.js";
import type {
  AiAdapterEnv,
  AiVerdictAdapter,
  FetchLike,
  GenerateVerdictInput,
  GenerateVerdictResult,
  GeminiAdapterConfig,
  OpenAiCompatibleAdapterConfig,
} from "./types.js";

export class ProviderNotConfiguredError extends Error {
  readonly name = "ProviderNotConfiguredError";

  constructor(provider: string, missing: string) {
    super(`${provider} adapter is not configured: missing ${missing}.`);
  }
}

export class ProviderResponseError extends Error {
  readonly name = "ProviderResponseError";
}

function valueFromConfigOrEnv(
  directValue: string | undefined,
  env: AiAdapterEnv | undefined,
  envName: string,
): string | undefined {
  return directValue ?? env?.[envName];
}

function parseJsonObjectFromText(text: string): unknown {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    const firstBrace = text.indexOf("{");
    const lastBrace = text.lastIndexOf("}");
    if (firstBrace >= 0 && lastBrace > firstBrace) {
      return JSON.parse(text.slice(firstBrace, lastBrace + 1)) as unknown;
    }
    throw new ProviderResponseError("Provider response did not contain valid JSON.");
  }
}

function getFetch(fetchOverride: FetchLike | undefined): FetchLike {
  const selectedFetch = fetchOverride ?? globalThis.fetch;
  if (!selectedFetch) {
    throw new ProviderNotConfiguredError("provider", "fetch implementation");
  }
  return selectedFetch.bind(globalThis) as FetchLike;
}

async function readProviderJson(response: Response): Promise<unknown> {
  const text = await response.text();
  if (!response.ok) {
    throw new ProviderResponseError(`Provider request failed with HTTP ${response.status}: ${text.slice(0, 300)}`);
  }
  return parseJsonObjectFromText(text);
}

export class OpenAiCompatibleVerdictAdapter implements AiVerdictAdapter {
  readonly provider = "openai-compatible" as const;
  readonly model: string;
  private readonly apiKey: string;
  private readonly baseUrl: string;
  private readonly fetchImpl: FetchLike;

  constructor(config: OpenAiCompatibleAdapterConfig) {
    this.model = config.model ?? valueFromConfigOrEnv(undefined, config.env, "OPENAI_COMPATIBLE_MODEL") ?? "gpt-5-nano";
    this.apiKey = valueFromConfigOrEnv(config.apiKey, config.env, config.apiKeyEnvName ?? "OPENAI_COMPATIBLE_API_KEY") ?? "";
    this.baseUrl = config.baseUrl ?? valueFromConfigOrEnv(undefined, config.env, "OPENAI_COMPATIBLE_BASE_URL") ?? "https://api.openai.com/v1";
    this.fetchImpl = getFetch(config.fetch);

    if (!this.apiKey) {
      throw new ProviderNotConfiguredError(this.provider, config.apiKeyEnvName ?? "OPENAI_COMPATIBLE_API_KEY");
    }
  }

  async generateVerdict(input: GenerateVerdictInput): Promise<GenerateVerdictResult> {
    const prompt = buildVerdictPrompt(input.pageScan);
    const response = await this.fetchImpl(`${this.baseUrl.replace(/\/$/u, "")}/chat/completions`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${this.apiKey}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        model: this.model,
        messages: prompt.messages,
        response_format: { type: "json_object" },
        temperature: 0,
      }),
    });

    const rawResponse = await readProviderJson(response);
    const content = extractOpenAiContent(rawResponse);
    const verdict = parseAiVerdict(parseJsonObjectFromText(content));
    assertEvidenceQuotesComeFromPage(verdict, input.pageScan);

    return { verdict, provider: this.provider, model: this.model, rawResponse };
  }
}

function extractOpenAiContent(rawResponse: unknown): string {
  if (
    typeof rawResponse === "object" &&
    rawResponse !== null &&
    "choices" in rawResponse &&
    Array.isArray(rawResponse.choices)
  ) {
    const firstChoice = rawResponse.choices[0] as unknown;
    if (
      typeof firstChoice === "object" &&
      firstChoice !== null &&
      "message" in firstChoice &&
      typeof firstChoice.message === "object" &&
      firstChoice.message !== null &&
      "content" in firstChoice.message &&
      typeof firstChoice.message.content === "string"
    ) {
      return firstChoice.message.content;
    }
  }

  throw new ProviderResponseError("OpenAI-compatible response did not include choices[0].message.content.");
}

export class GeminiVerdictAdapter implements AiVerdictAdapter {
  readonly provider = "gemini" as const;
  readonly model: string;
  private readonly apiKey: string;
  private readonly baseUrl: string;
  private readonly fetchImpl: FetchLike;

  constructor(config: GeminiAdapterConfig) {
    this.model = config.model ?? valueFromConfigOrEnv(undefined, config.env, "GEMINI_MODEL") ?? "gemini-2.5-flash-lite";
    this.apiKey = valueFromConfigOrEnv(config.apiKey, config.env, config.apiKeyEnvName ?? "GEMINI_API_KEY") ?? "";
    this.baseUrl = config.baseUrl ?? valueFromConfigOrEnv(undefined, config.env, "GEMINI_BASE_URL") ?? "https://generativelanguage.googleapis.com/v1beta";
    this.fetchImpl = getFetch(config.fetch);

    if (!this.apiKey) {
      throw new ProviderNotConfiguredError(this.provider, config.apiKeyEnvName ?? "GEMINI_API_KEY");
    }
  }

  async generateVerdict(input: GenerateVerdictInput): Promise<GenerateVerdictResult> {
    const prompt = buildVerdictPrompt(input.pageScan);
    const combinedPrompt = prompt.messages.map((message) => `${message.role.toUpperCase()}: ${message.content}`).join("\n\n");
    const url = `${this.baseUrl.replace(/\/$/u, "")}/models/${encodeURIComponent(this.model)}:generateContent?key=${encodeURIComponent(this.apiKey)}`;
    const response = await this.fetchImpl(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: combinedPrompt }] }],
        generationConfig: {
          responseMimeType: "application/json",
          temperature: 0,
        },
      }),
    });

    const rawResponse = await readProviderJson(response);
    const content = extractGeminiContent(rawResponse);
    const verdict = parseAiVerdict(parseJsonObjectFromText(content));
    assertEvidenceQuotesComeFromPage(verdict, input.pageScan);

    return { verdict, provider: this.provider, model: this.model, rawResponse };
  }
}

function extractGeminiContent(rawResponse: unknown): string {
  if (
    typeof rawResponse === "object" &&
    rawResponse !== null &&
    "candidates" in rawResponse &&
    Array.isArray(rawResponse.candidates)
  ) {
    const firstCandidate = rawResponse.candidates[0] as unknown;
    if (
      typeof firstCandidate === "object" &&
      firstCandidate !== null &&
      "content" in firstCandidate &&
      typeof firstCandidate.content === "object" &&
      firstCandidate.content !== null &&
      "parts" in firstCandidate.content &&
      Array.isArray(firstCandidate.content.parts)
    ) {
      const firstPart = firstCandidate.content.parts[0] as unknown;
      if (typeof firstPart === "object" && firstPart !== null && "text" in firstPart && typeof firstPart.text === "string") {
        return firstPart.text;
      }
    }
  }

  throw new ProviderResponseError("Gemini response did not include candidates[0].content.parts[0].text.");
}
