import { MockVerdictAdapter } from "./mock.js";
import { GeminiVerdictAdapter, OpenAiCompatibleVerdictAdapter } from "./providers.js";
import type { AiAdapterConfig, AiVerdictAdapter, GeminiAdapterConfig, OpenAiCompatibleAdapterConfig } from "./types.js";

export function createAiAdapter(config: AiAdapterConfig = { provider: "mock" }): AiVerdictAdapter {
  const provider = config.provider ?? "mock";

  switch (provider) {
    case "mock":
      return new MockVerdictAdapter();
    case "openai-compatible":
      return new OpenAiCompatibleVerdictAdapter(config as OpenAiCompatibleAdapterConfig);
    case "gemini":
      return new GeminiVerdictAdapter(config as GeminiAdapterConfig);
  }
}

export { createMockVerdict, MockVerdictAdapter } from "./mock.js";
export { buildVerdictPrompt } from "./prompt.js";
export {
  GeminiVerdictAdapter,
  OpenAiCompatibleVerdictAdapter,
  ProviderNotConfiguredError,
  ProviderResponseError,
} from "./providers.js";
export type {
  AiAdapterConfig,
  AiAdapterEnv,
  AiProvider,
  AiVerdictAdapter,
  FetchLike,
  GenerateVerdictInput,
  GenerateVerdictResult,
  GeminiAdapterConfig,
  MockAdapterConfig,
  OpenAiCompatibleAdapterConfig,
} from "./types.js";
