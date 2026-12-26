"use client";

import { useEffect, useState } from "react";
import {
  PROVIDERS,
  PROVIDER_ORDER,
  SEARCH_PROVIDERS,
  SEARCH_PROVIDER_ORDER,
  getEffectiveBaseUrl,
  getProviderMeta,
  isLLMConfigured,
  isSearchConfigured,
} from "@/lib/providers";
import { testLLMConnection } from "@/lib/llm";
import { testSearchConnection } from "@/lib/search";
import type {
  AppSettings,
  LLMProviderId,
  SearchProviderId,
} from "@/lib/types";
import {
  ArrowRightIcon,
  CheckIcon,
  CloseIcon,
  EyeIcon,
  EyeOffIcon,
  GlobeIcon,
  SparkIcon,
} from "./Icons";

interface SettingsDialogProps {
  open: boolean;
  settings: AppSettings;
  onClose: () => void;
  onSettingsChange: (next: AppSettings) => void;
}

type TestStatus = {
  signature: string;
  status: "testing" | "ok" | "error";
  message?: string;
};

const inputClass =
  "w-full rounded-xl border border-white/10 bg-black/35 px-3 py-2.5 text-sm text-zinc-100 outline-none transition placeholder:text-zinc-600 focus:border-amber-400/50 focus:ring-2 focus:ring-amber-400/10";

const labelClass =
  "mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.14em] text-zinc-400";

export function SettingsDialog({
  open,
  settings,
  onClose,
  onSettingsChange,
}: SettingsDialogProps) {
  const [tab, setTab] = useState<"llm" | "search">("llm");
  const [showLlmKey, setShowLlmKey] = useState(false);
  const [showSearchKey, setShowSearchKey] = useState(false);
  const [llmTest, setLlmTest] = useState<TestStatus | null>(null);
  const [searchTest, setSearchTest] = useState<TestStatus | null>(null);

  const llm = settings.llm;
  const search = settings.search;
  const llmMeta = getProviderMeta(llm.provider);
  const searchMeta = SEARCH_PROVIDERS[search.provider];
  const llmSignature = JSON.stringify([llm.provider, llm.apiKey, llm.baseUrl, llm.model]);
  const searchSignature = JSON.stringify([
    search.provider,
    search.apiKey,
    search.mcpUrl,
    search.mcpToken,
    search.mcpToolName,
  ]);
  const currentLlmTest = llmTest?.signature === llmSignature ? llmTest : null;
  const currentSearchTest = searchTest?.signature === searchSignature ? searchTest : null;

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [open, onClose]);

  if (!open) return null;

  const updateLLM = (patch: Partial<AppSettings["llm"]>) => {
    onSettingsChange({ ...settings, llm: { ...settings.llm, ...patch } });
  };
  const updateSearch = (patch: Partial<AppSettings["search"]>) => {
    onSettingsChange({ ...settings, search: { ...settings.search, ...patch } });
  };

  const handleLLMProviderChange = (provider: LLMProviderId) => {
    const meta = getProviderMeta(provider);
    updateLLM({
      provider,
      apiKey: "",
      baseUrl: "",
      model: meta.defaultModel,
    });
  };

  const handleSearchProviderChange = (provider: SearchProviderId) => {
    updateSearch({ provider });
  };

  const runLlmTest = async () => {
    const signature = llmSignature;
    setLlmTest({ signature, status: "testing" });
    try {
      const reply = await testLLMConnection(settings.llm);
      setLlmTest({
        signature,
        status: "ok",
        message: reply ? `Connected — model replied: “${reply}”` : "Connected.",
      });
    } catch (error) {
      setLlmTest({
        signature,
        status: "error",
        message: error instanceof Error ? error.message : "Connection test failed.",
      });
    }
  };

  const runSearchTest = async () => {
    const signature = searchSignature;
    setSearchTest({ signature, status: "testing" });
    try {
      const message = await testSearchConnection(settings.search);
      setSearchTest({ signature, status: "ok", message });
    } catch (error) {
      setSearchTest({
        signature,
        status: "error",
        message: error instanceof Error ? error.message : "Search test failed.",
      });
    }
  };

  const effectiveBaseUrl = getEffectiveBaseUrl(llm);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 backdrop-blur-sm sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Settings"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-white/10 bg-zinc-950/95 shadow-2xl shadow-black/60">
        <div className="flex items-center justify-between gap-4 border-b border-white/10 px-5 py-4 sm:px-6">
          <div>
            <h2 className="text-base font-semibold tracking-tight text-zinc-50">
              Connection settings
            </h2>
            <p className="text-xs text-zinc-500">
              Bring your own LLM and web search keys. Nothing is sent to a server we own.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-white/10 p-2 text-zinc-400 transition hover:border-white/20 hover:bg-white/5 hover:text-zinc-100"
            aria-label="Close settings"
          >
            <CloseIcon className="h-4 w-4" />
          </button>
        </div>

        <div className="flex gap-1 border-b border-white/10 px-5 pt-3 sm:px-6">
          <button
            type="button"
            onClick={() => setTab("llm")}
            className={`inline-flex items-center gap-2 rounded-t-lg border-b-2 px-3 py-2.5 text-xs font-medium transition ${
              tab === "llm"
                ? "border-amber-400 text-amber-300"
                : "border-transparent text-zinc-500 hover:text-zinc-300"
            }`}
          >
            <SparkIcon className="h-3.5 w-3.5" />
            LLM provider
          </button>
          <button
            type="button"
            onClick={() => setTab("search")}
            className={`inline-flex items-center gap-2 rounded-t-lg border-b-2 px-3 py-2.5 text-xs font-medium transition ${
              tab === "search"
                ? "border-amber-400 text-amber-300"
                : "border-transparent text-zinc-500 hover:text-zinc-300"
            }`}
          >
            <GlobeIcon className="h-3.5 w-3.5" />
            Web search
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-6">
          {tab === "llm" ? (
            <div className="space-y-4">
              <div>
                <label className={labelClass} htmlFor="llm-provider">
                  Provider
                </label>
                <select
                  id="llm-provider"
                  value={llm.provider}
                  onChange={(event) => handleLLMProviderChange(event.target.value as LLMProviderId)}
                  className={inputClass}
                >
                  {PROVIDER_ORDER.map((id) => (
                    <option key={id} value={id} className="bg-zinc-900">
                      {PROVIDERS[id].label}
                    </option>
                  ))}
                </select>
                <p className="mt-1.5 text-[11px] leading-relaxed text-zinc-500">
                  {llmMeta.hint}
                </p>
              </div>

              <div>
                <label className={labelClass} htmlFor="llm-api-key">
                  API key{" "}
                  <span className="font-normal normal-case tracking-normal text-zinc-600">
                    {llmMeta.requiresKey ? "(required)" : "(optional)"}
                  </span>
                </label>
                <div className="relative">
                  <input
                    id="llm-api-key"
                    type={showLlmKey ? "text" : "password"}
                    value={llm.apiKey}
                    onChange={(event) => updateLLM({ apiKey: event.target.value })}
                    placeholder={llmMeta.keyPlaceholder}
                    autoComplete="off"
                    spellCheck={false}
                    className={`${inputClass} pr-11`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowLlmKey((value) => !value)}
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-lg p-2 text-zinc-500 transition hover:text-zinc-200"
                    aria-label={showLlmKey ? "Hide API key" : "Show API key"}
                  >
                    {showLlmKey ? <EyeOffIcon className="h-4 w-4" /> : <EyeIcon className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className={labelClass} htmlFor="llm-base-url">
                  Custom base URL{" "}
                  <span className="font-normal normal-case tracking-normal text-zinc-600">
                    (optional)
                  </span>
                </label>
                <input
                  id="llm-base-url"
                  type="url"
                  value={llm.baseUrl}
                  onChange={(event) => updateLLM({ baseUrl: event.target.value })}
                  placeholder={llmMeta.defaultBaseUrl || llmMeta.baseUrlPlaceholder}
                  autoComplete="off"
                  spellCheck={false}
                  className={inputClass}
                />
                <p className="mt-1.5 break-all text-[11px] text-zinc-500">
                  Effective endpoint: <span className="font-mono text-zinc-400">{effectiveBaseUrl || "—"}</span>
                </p>
              </div>

              <div>
                <label className={labelClass} htmlFor="llm-model">
                  Model
                </label>
                <input
                  id="llm-model"
                  list="llm-model-suggestions"
                  value={llm.model}
                  onChange={(event) => updateLLM({ model: event.target.value })}
                  placeholder={llmMeta.defaultModel || "model-id"}
                  autoComplete="off"
                  spellCheck={false}
                  className={inputClass}
                />
                <datalist id="llm-model-suggestions">
                  {llmMeta.suggestedModels.map((model) => (
                    <option key={model} value={model} />
                  ))}
                </datalist>
                {llmMeta.suggestedModels.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {llmMeta.suggestedModels.map((model) => (
                      <button
                        key={model}
                        type="button"
                        onClick={() => updateLLM({ model })}
                        className={`rounded-full border px-2.5 py-1 text-[10px] transition ${
                          llm.model === model
                            ? "border-amber-400/40 bg-amber-400/10 text-amber-300"
                            : "border-white/10 bg-white/5 text-zinc-400 hover:border-white/20 hover:text-zinc-200"
                        }`}
                      >
                        {model}
                      </button>
                    ))}
                  </div>
                )}
                <p className="mt-1.5 text-[11px] text-zinc-500">
                  Pick a known model or type any model ID supported by the provider.
                </p>
              </div>

              <div className="rounded-2xl border border-white/10 bg-black/25 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="text-xs text-zinc-400">
                    {isLLMConfigured(llm) ? "LLM settings look complete." : "Add the required fields to enable chat."}
                  </div>
                  <button
                    type="button"
                    onClick={runLlmTest}
                    disabled={!isLLMConfigured(llm) || currentLlmTest?.status === "testing"}
                    className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs font-medium text-zinc-200 transition hover:border-white/20 hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    {currentLlmTest?.status === "testing" ? (
                      <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-zinc-500 border-t-amber-300" />
                    ) : (
                      <ArrowRightIcon className="h-3.5 w-3.5" />
                    )}
                    Test LLM
                  </button>
                </div>
                {currentLlmTest?.status === "ok" && (
                  <p className="mt-2 flex items-start gap-1.5 text-[11px] leading-relaxed text-emerald-300">
                    <CheckIcon className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span className="break-words">{currentLlmTest.message}</span>
                  </p>
                )}
                {currentLlmTest?.status === "error" && (
                  <p className="mt-2 break-words text-[11px] leading-relaxed text-rose-300">
                    {currentLlmTest.message}
                  </p>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div>
                <label className={labelClass} htmlFor="search-provider">
                  Search source
                </label>
                <select
                  id="search-provider"
                  value={search.provider}
                  onChange={(event) =>
                    handleSearchProviderChange(event.target.value as SearchProviderId)
                  }
                  className={inputClass}
                >
                  {SEARCH_PROVIDER_ORDER.map((id) => (
                    <option key={id} value={id} className="bg-zinc-900">
                      {SEARCH_PROVIDERS[id].label}
                    </option>
                  ))}
                </select>
                <p className="mt-1.5 text-[11px] leading-relaxed text-zinc-500">
                  {searchMeta.hint}
                </p>
              </div>

              {search.provider === "mcp" ? (
                <>
                  <div>
                    <label className={labelClass} htmlFor="mcp-url">
                      MCP server URL
                    </label>
                    <input
                      id="mcp-url"
                      type="url"
                      value={search.mcpUrl}
                      onChange={(event) => updateSearch({ mcpUrl: event.target.value })}
                      placeholder="https://your-search-mcp.example/mcp"
                      autoComplete="off"
                      spellCheck={false}
                      className={inputClass}
                    />
                    <p className="mt-1.5 text-[11px] leading-relaxed text-zinc-500">
                      Must speak MCP Streamable HTTP and allow browser (CORS) requests. The app lists tools, chooses a
                      search tool automatically, and calls it with your query.
                    </p>
                  </div>
                  <div>
                    <label className={labelClass} htmlFor="mcp-token">
                      Bearer token{" "}
                      <span className="font-normal normal-case tracking-normal text-zinc-600">
                        (optional)
                      </span>
                    </label>
                    <input
                      id="mcp-token"
                      type="password"
                      value={search.mcpToken}
                      onChange={(event) => updateSearch({ mcpToken: event.target.value })}
                      placeholder="Optional Authorization: Bearer token"
                      autoComplete="off"
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className={labelClass} htmlFor="mcp-tool">
                      Tool name override{" "}
                      <span className="font-normal normal-case tracking-normal text-zinc-600">
                        (optional)
                      </span>
                    </label>
                    <input
                      id="mcp-tool"
                      type="text"
                      value={search.mcpToolName}
                      onChange={(event) => updateSearch({ mcpToolName: event.target.value })}
                      placeholder="Auto-detect, e.g. web_search"
                      autoComplete="off"
                      spellCheck={false}
                      className={inputClass}
                    />
                  </div>
                </>
              ) : (
                <div>
                  <label className={labelClass} htmlFor="search-api-key">
                    API key
                  </label>
                  <div className="relative">
                    <input
                      id="search-api-key"
                      type={showSearchKey ? "text" : "password"}
                      value={search.apiKey}
                      onChange={(event) => updateSearch({ apiKey: event.target.value })}
                      placeholder={searchMeta.keyPlaceholder}
                      autoComplete="off"
                      spellCheck={false}
                      className={`${inputClass} pr-11`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowSearchKey((value) => !value)}
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-lg p-2 text-zinc-500 transition hover:text-zinc-200"
                      aria-label={showSearchKey ? "Hide search API key" : "Show search API key"}
                    >
                      {showSearchKey ? (
                        <EyeOffIcon className="h-4 w-4" />
                      ) : (
                        <EyeIcon className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>
              )}

              <div className="rounded-2xl border border-white/10 bg-black/25 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="text-xs text-zinc-400">
                    {isSearchConfigured(search)
                      ? "Search settings look complete."
                      : "Add a search provider or MCP URL to enable research."}
                  </div>
                  <button
                    type="button"
                    onClick={runSearchTest}
                    disabled={!isSearchConfigured(search) || currentSearchTest?.status === "testing"}
                    className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs font-medium text-zinc-200 transition hover:border-white/20 hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    {currentSearchTest?.status === "testing" ? (
                      <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-zinc-500 border-t-amber-300" />
                    ) : (
                      <GlobeIcon className="h-3.5 w-3.5" />
                    )}
                    Test search
                  </button>
                </div>
                {currentSearchTest?.status === "ok" && (
                  <p className="mt-2 flex items-start gap-1.5 text-[11px] leading-relaxed text-emerald-300">
                    <CheckIcon className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span className="break-words">{currentSearchTest.message}</span>
                  </p>
                )}
                {currentSearchTest?.status === "error" && (
                  <p className="mt-2 break-words text-[11px] leading-relaxed text-rose-300">
                    {currentSearchTest.message}
                  </p>
                )}
              </div>
            </div>
          )}
        </div>

        <div className="border-t border-white/10 px-5 py-4 sm:px-6">
          <p className="text-[11px] leading-relaxed text-zinc-500">
            Keys are stored only in this browser&apos;s localStorage and sent directly from your browser to the
            selected provider/search service. If a service blocks browser requests with CORS, use a browser-friendly
            endpoint or a remote MCP server that allows CORS.
          </p>
          <div className="mt-3 flex justify-end">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl bg-amber-400 px-4 py-2 text-sm font-semibold text-zinc-950 transition hover:bg-amber-300"
            >
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
