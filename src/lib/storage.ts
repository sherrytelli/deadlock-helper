import { useSyncExternalStore } from "react";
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

const SERVER_SETTINGS = createDefaultSettings();
let cachedRaw: string | null | undefined = undefined;
let cachedSettings: AppSettings = SERVER_SETTINGS;
const listeners = new Set<() => void>();

function getSnapshot(): AppSettings {
  if (typeof window === "undefined") return SERVER_SETTINGS;
  let raw: string | null;
  try {
    raw = window.localStorage.getItem(STORAGE_KEY);
  } catch {
    raw = null;
  }
  if (cachedRaw === raw) return cachedSettings;
  cachedRaw = raw;
  if (!raw) {
    cachedSettings = createDefaultSettings();
    return cachedSettings;
  }
  try {
    cachedSettings = sanitizeSettings(JSON.parse(raw));
  } catch {
    cachedSettings = createDefaultSettings();
  }
  return cachedSettings;
}

function getServerSnapshot(): AppSettings {
  return SERVER_SETTINGS;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY || event.key === null) listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

export function saveSettings(settings: AppSettings): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Storage can be unavailable in private browsing or full quota.
  }
  cachedRaw = undefined;
  listeners.forEach((listener) => listener());
}

export function loadSettings(): AppSettings {
  return getSnapshot();
}

export function useSettings(): AppSettings {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
