import type {
  AppSettings,
  LLMProviderId,
  LLMSettings,
  SearchProviderId,
  SearchSettings,
} from "./types";

export interface ProviderMeta {
  id: LLMProviderId;
  label: string;
  protocol: "openai" | "anthropic" | "google";
  defaultBaseUrl: string;
  defaultModel: string;
  suggestedModels: string[];
  requiresKey: boolean;
  keyPlaceholder: string;
  baseUrlPlaceholder: string;
  hint: string;
}

export const PROVIDERS: Record<LLMProviderId, ProviderMeta> = {
  openrouter: {
    id: "openrouter",
    label: "OpenRouter",
    protocol: "openai",
    defaultBaseUrl: "https://openrouter.ai/api/v1",
    defaultModel: "openrouter/auto",
    suggestedModels: [
      "openrouter/auto",
      "google/gemini-2.5-flash",
      "openai/gpt-4.1-mini",
      "anthropic/claude-sonnet-4.5",
    ],
    requiresKey: true,
    keyPlaceholder: "sk-or-v1-…",
    baseUrlPlaceholder: "https://openrouter.ai/api/v1",
    hint: "One key for hundreds of models. Vision depends on the routed model.",
  },
  openai: {
    id: "openai",
    label: "OpenAI",
    protocol: "openai",
    defaultBaseUrl: "https://api.openai.com/v1",
    defaultModel: "gpt-4.1-mini",
    suggestedModels: ["gpt-4.1-mini", "gpt-4.1", "gpt-4o-mini", "gpt-4o"],
    requiresKey: true,
    keyPlaceholder: "sk-…",
    baseUrlPlaceholder: "https://api.openai.com/v1",
    hint: "Use a vision-capable model for screenshots.",
  },
  anthropic: {
    id: "anthropic",
    label: "Anthropic",
    protocol: "anthropic",
    defaultBaseUrl: "https://api.anthropic.com",
    defaultModel: "claude-sonnet-4-5",
    suggestedModels: [
      "claude-sonnet-4-5",
      "claude-haiku-4-5",
      "claude-opus-4-1",
      "claude-3-7-sonnet-latest",
    ],
    requiresKey: true,
    keyPlaceholder: "sk-ant-…",
    baseUrlPlaceholder: "https://api.anthropic.com",
    hint: "Claude models support screenshots out of the box.",
  },
  google: {
    id: "google",
    label: "Google Gemini",
    protocol: "google",
    defaultBaseUrl: "https://generativelanguage.googleapis.com",
    defaultModel: "gemini-2.5-flash",
    suggestedModels: ["gemini-2.5-flash", "gemini-2.5-pro", "gemini-2.0-flash"],
    requiresKey: true,
    keyPlaceholder: "AIza…",
    baseUrlPlaceholder: "https://generativelanguage.googleapis.com",
    hint: "Gemini models support screenshots and fast JSON output.",
  },
  groq: {
    id: "groq",
    label: "Groq",
    protocol: "openai",
    defaultBaseUrl: "https://api.groq.com/openai/v1",
    defaultModel: "llama-3.3-70b-versatile",
    suggestedModels: [
      "llama-3.3-70b-versatile",
      "llama-3.1-8b-instant",
      "openai/gpt-oss-120b",
    ],
    requiresKey: true,
    keyPlaceholder: "gsk_…",
    baseUrlPlaceholder: "https://api.groq.com/openai/v1",
    hint: "Fast OpenAI-compatible endpoint. Check which models accept images.",
  },
  mistral: {
    id: "mistral",
    label: "Mistral",
    protocol: "openai",
    defaultBaseUrl: "https://api.mistral.ai/v1",
    defaultModel: "mistral-small-latest",
    suggestedModels: ["mistral-small-latest", "mistral-medium-latest", "pixtral-large-latest"],
    requiresKey: true,
    keyPlaceholder: "…",
    baseUrlPlaceholder: "https://api.mistral.ai/v1",
    hint: "Pixtral models support screenshots.",
  },
  ollama: {
    id: "ollama",
    label: "Ollama (local)",
    protocol: "openai",
    defaultBaseUrl: "http://localhost:11434/v1",
    defaultModel: "llama3.2",
    suggestedModels: ["llama3.2", "qwen2.5vl", "llava"],
    requiresKey: false,
    keyPlaceholder: "Not required",
    baseUrlPlaceholder: "http://localhost:11434/v1",
    hint: "Ollama must allow this site's origin via OLLAMA_ORIGINS.",
  },
  custom: {
    id: "custom",
    label: "Custom (OpenAI-compatible)",
    protocol: "openai",
    defaultBaseUrl: "",
    defaultModel: "",
    suggestedModels: [],
    requiresKey: false,
    keyPlaceholder: "Optional",
    baseUrlPlaceholder: "https://your-endpoint.example/v1",
    hint: "Any OpenAI-compatible /chat/completions endpoint, including LM Studio or vLLM.",
  },
};

export const PROVIDER_ORDER: LLMProviderId[] = [
  "openrouter",
  "openai",
  "anthropic",
  "google",
  "groq",
  "mistral",
  "ollama",
  "custom",
];

export interface SearchProviderMeta {
  id: SearchProviderId;
  label: string;
  keyPlaceholder: string;
  hint: string;
}

export const SEARCH_PROVIDERS: Record<SearchProviderId, SearchProviderMeta> = {
  mcp: {
    id: "mcp",
    label: "Web Search MCP server",
    keyPlaceholder: "Optional bearer token",
    hint: "Connects directly from the browser to a Streamable HTTP MCP server exposing a search tool.",
  },
  tavily: {
    id: "tavily",
    label: "Tavily",
    keyPlaceholder: "tvly-…",
    hint: "AI search API. Returns snippets and optional page content.",
  },
  exa: {
    id: "exa",
    label: "Exa",
    keyPlaceholder: "…",
    hint: "Semantic web search with extracted page text.",
  },
  brave: {
    id: "brave",
    label: "Brave Search",
    keyPlaceholder: "BSA…",
    hint: "Brave Web Search API key from the Brave Search dashboard.",
  },
  serper: {
    id: "serper",
    label: "Serper (Google)",
    keyPlaceholder: "…",
    hint: "Google search results through serper.dev.",
  },
};

export const SEARCH_PROVIDER_ORDER: SearchProviderId[] = [
  "mcp",
  "tavily",
  "exa",
  "brave",
  "serper",
];

export function createDefaultSettings(): AppSettings {
  const llmProvider = PROVIDERS.openrouter;
  const searchProvider = SEARCH_PROVIDERS.mcp;
  return {
    llm: {
      provider: llmProvider.id,
      apiKey: "",
      baseUrl: "",
      model: llmProvider.defaultModel,
    },
    search: {
      provider: searchProvider.id,
      apiKey: "",
      mcpUrl: "",
      mcpToken: "",
      mcpToolName: "",
    },
  };
}

export function getProviderMeta(provider: LLMProviderId): ProviderMeta {
  return PROVIDERS[provider] ?? PROVIDERS.custom;
}

export function getEffectiveBaseUrl(llm: LLMSettings): string {
  const meta = getProviderMeta(llm.provider);
  return (llm.baseUrl.trim() || meta.defaultBaseUrl).replace(/\/+$/, "");
}

export function isLLMConfigured(llm: LLMSettings): boolean {
  const meta = getProviderMeta(llm.provider);
  if (!llm.model.trim()) return false;
  if (meta.requiresKey && !llm.apiKey.trim()) return false;
  if ((llm.provider === "custom" || llm.provider === "ollama") && !getEffectiveBaseUrl(llm)) {
    return false;
  }
  return true;
}

export function isSearchConfigured(search: SearchSettings): boolean {
  if (search.provider === "mcp") {
    return /^https?:\/\//i.test(search.mcpUrl.trim());
  }
  return Boolean(search.apiKey.trim());
}

export function getSearchProviderMeta(provider: SearchProviderId): SearchProviderMeta {
  return SEARCH_PROVIDERS[provider] ?? SEARCH_PROVIDERS.mcp;
}
