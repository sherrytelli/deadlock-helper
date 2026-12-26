import {
  PROVIDERS,
  SEARCH_PROVIDERS,
  createDefaultSettings,
} from "./providers";
import type { AppSettings, LLMProviderId, SearchProviderId } from "./types";

const STORAGE_KEY = "deadlock-helper:settings:v1";

function isLLMProvider(value: unknown): value is LLMProviderId {
  return typeof value === "string" && value in PROVIDERS;
}

function isSearchProvider(value: unknown): value is SearchProviderId {
  return typeof value === "string" && value in SEARCH_PROVIDERS;
}

function stringValue(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

export function sanitizeSettings(value: unknown): AppSettings {
  const defaults = createDefaultSettings();
  if (!value || typeof value !== "object") return defaults;
  const source = value as {
    llm?: Record<string, unknown>;
    search?: Record<string, unknown>;
  };
  const llmSource = source.llm ?? {};
  const searchSource = source.search ?? {};
  const provider = isLLMProvider(llmSource.provider)
    ? llmSource.provider
    : defaults.llm.provider;
  const searchProvider = isSearchProvider(searchSource.provider)
    ? searchSource.provider
    : defaults.search.provider;

  return {
    llm: {
      provider,
      apiKey: stringValue(llmSource.apiKey),
      baseUrl: stringValue(llmSource.baseUrl),
      model:
        stringValue(llmSource.model) ||
        (provider === defaults.llm.provider ? defaults.llm.model : PROVIDERS[provider].defaultModel),
    },
    search: {
      provider: searchProvider,
      apiKey: stringValue(searchSource.apiKey),
      mcpUrl: stringValue(searchSource.mcpUrl),
      mcpToken: stringValue(searchSource.mcpToken),
      mcpToolName: stringValue(searchSource.mcpToolName),
    },
  };
}

export function loadSettings(): AppSettings {
  if (typeof window === "undefined") return createDefaultSettings();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultSettings();
    return sanitizeSettings(JSON.parse(raw));
  } catch {
    return createDefaultSettings();
  }
}

export function saveSettings(settings: AppSettings): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Storage can be unavailable in private browsing or full quota; settings stay in memory.
  }
}
