"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  buildSearchQueries,
  extractHeroesFromInput,
  generateGuide,
} from "@/lib/deadlock";
import {
  getProviderMeta,
  getSearchProviderMeta,
  isLLMConfigured,
  isSearchConfigured,
} from "@/lib/providers";
import { runWebSearches } from "@/lib/search";
import { saveSettings, useSettings } from "@/lib/storage";
import type { AppSettings, ChatMessage } from "@/lib/types";
import { ChatMessageView, HelperAvatar } from "./ChatMessageView";
import { Composer } from "./Composer";
import { EmptyState } from "./EmptyState";
import { CrosshairIcon, SettingsIcon, TrashIcon } from "./Icons";
import { ReviewCard, type ReviewData } from "./ReviewCard";
import { SettingsDialog } from "./SettingsDialog";

interface PendingState {
  label: string;
  detail?: string;
  progress?: { current: number; total: number };
}

function nextId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function getErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  return "Something unexpected went wrong. Please try again.";
}

function clip(text: string, limit = 220): string {
  return text.length > limit ? `${text.slice(0, limit)}…` : text;
}

export function DeadlockHelper() {
  const settings = useSettings();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [images, setImages] = useState<string[]>([]);
  const [pending, setPending] = useState<PendingState | null>(null);
  const [review, setReview] = useState<ReviewData | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  const pendingActive = pending !== null;
  const reviewActive = review !== null;
  const scrollStateRef = useRef({
    messageCount: messages.length,
    pending: pendingActive,
    review: reviewActive,
  });
  useEffect(() => {
    const previous = scrollStateRef.current;
    const next = {
      messageCount: messages.length,
      pending: pendingActive,
      review: reviewActive,
    };
    if (
      previous.messageCount === next.messageCount &&
      previous.pending === next.pending &&
      previous.review === next.review
    ) {
      return;
    }
    scrollStateRef.current = next;
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages.length, pendingActive, reviewActive]);

  const appendMessage = useCallback((message: ChatMessage) => {
    setMessages((previous) => [...previous, message]);
  }, []);

  const llmReady = isLLMConfigured(settings.llm);
  const searchReady = isSearchConfigured(settings.search);
  const fullyReady = llmReady && searchReady;
  const llmLabel = getProviderMeta(settings.llm.provider).label;
  const searchLabel = getSearchProviderMeta(settings.search.provider).label;

  const runAnalysis = useCallback(
    async (hero: string, enemies: string[]) => {
      setPending(null);
      if (!isLLMConfigured(settings.llm)) {
        appendMessage({
          id: nextId(),
          role: "assistant",
          kind: "error",
          text: "Your LLM provider is not configured. Open Settings and add the provider, model, and API key (if required).",
        });
        setSettingsOpen(true);
        return;
      }
      if (!isSearchConfigured(settings.search)) {
        appendMessage({
          id: nextId(),
          role: "assistant",
          kind: "error",
          text: "Web search is not configured. Open Settings and connect a search MCP server or add a search API key.",
        });
        setSettingsOpen(true);
        return;
      }

      setPending({
        label: "Researching the current Deadlock meta…",
        detail: "Finding recent builds, item order, and counter picks",
      });

      try {
        const queries = buildSearchQueries(hero, enemies);
        const { results, warnings } = await runWebSearches(
          queries,
          settings.search,
          (message, current, total) => {
            setPending({
              label: "Researching builds & counters…",
              detail: clip(message, 140),
              progress: { current, total },
            });
          },
        );

        if (!results.length) {
          throw new Error(
            "Web search returned no results. Check the search provider or try a more specific hero name.",
          );
        }

        setPending({
          label: `Reading ${results.length} sources…`,
          detail: "Writing 3 builds with ordered items and counters for each enemy",
        });

        const guide = await generateGuide(hero, enemies, results, settings.llm);
        appendMessage({ id: nextId(), role: "assistant", kind: "guide", guide });

        if (warnings.length) {
          appendMessage({
            id: nextId(),
            role: "assistant",
            kind: "note",
            text: `Some searches were skipped:\n${warnings
              .slice(0, 3)
              .map((warning) => `• ${clip(warning, 220)}`)
              .join("\n")}`,
          });
        }
      } catch (error) {
        appendMessage({
          id: nextId(),
          role: "assistant",
          kind: "error",
          text: getErrorMessage(error),
        });
      } finally {
        setPending(null);
      }
    },
    [appendMessage, settings.llm, settings.search],
  );

  async function handleSend() {
    if (pending || review) return;
    const text = draft.trim();
    const attachments = images;
    if (!text && attachments.length === 0) return;

    if (!isLLMConfigured(settings.llm)) {
      appendMessage({
        id: nextId(),
        role: "assistant",
        kind: "error",
        text: "Your LLM provider is not configured. Open Settings and add the provider, model, and API key (if required).",
      });
      setSettingsOpen(true);
      return;
    }

    appendMessage({
      id: nextId(),
      role: "user",
      text,
      ...(attachments.length ? { images: attachments } : {}),
    });
    setDraft("");
    setImages([]);

    if (attachments.length > 0) {
      setPending({
        label: "Reading your screenshot…",
        detail: "Identifying your hero and the enemy team",
      });
      try {
        const extraction = await extractHeroesFromInput(text, attachments, settings.llm);
        setPending(null);
        setReview({
          hero: extraction.hero ?? "",
          enemiesText: extraction.enemies.join(", "),
          notice: extraction.hero
            ? undefined
            : "I could not confidently identify your hero from the screenshot. Add or edit it below.",
        });
      } catch (error) {
        setPending(null);
        setReview({
          hero: "",
          enemiesText: "",
          notice: `${getErrorMessage(error)} You can still enter the hero and enemy names manually below.`,
        });
      }
      return;
    }

    setPending({
      label: "Reading your message…",
      detail: "Identifying your hero and the enemy team",
    });
    try {
      const extraction = await extractHeroesFromInput(text, [], settings.llm);
      if (!extraction.hero) {
        setPending(null);
        setReview({
          hero: "",
          enemiesText: extraction.enemies.join(", "),
          notice: "I could not tell which hero you are playing. Confirm the details below.",
        });
        return;
      }
      await runAnalysis(extraction.hero, extraction.enemies);
    } catch (error) {
      setPending(null);
      appendMessage({
        id: nextId(),
        role: "assistant",
        kind: "error",
        text: getErrorMessage(error),
      });
    }
  }

  function handleReviewConfirm(hero: string, enemies: string[]) {
    setReview(null);
    void runAnalysis(hero, enemies);
  }

  function clearConversation() {
    if (pending) return;
    setMessages([]);
    setReview(null);
    setDraft("");
    setImages([]);
  }

  return (
    <div className="relative flex h-dvh flex-col overflow-hidden">
      <div className="pointer-events-none absolute inset-0 -z-10 bg-zinc-950" />
      <div className="app-backdrop pointer-events-none absolute inset-0 -z-10" />
      <div className="app-grid pointer-events-none absolute inset-0 -z-10" />

      <header className="relative z-20 shrink-0 border-b border-white/10 bg-zinc-950/70 backdrop-blur-xl">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-3 py-3 sm:px-6 sm:py-3.5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl border border-amber-400/30 bg-gradient-to-br from-amber-400/20 to-orange-500/10 text-amber-300 shadow-lg shadow-amber-950/30">
              <CrosshairIcon className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-semibold tracking-tight text-zinc-50">Deadlock Helper</h1>
                <span className="hidden rounded-full border border-white/10 bg-white/[0.03] px-2 py-0.5 text-[9px] font-medium uppercase tracking-[0.16em] text-zinc-500 sm:inline-block">
                  Meta assistant
                </span>
              </div>
              <p className="text-[11px] text-zinc-500">Builds · item order · counters</p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={clearConversation}
              disabled={!messages.length || pendingActive || reviewActive}
              className="rounded-xl border border-white/10 p-2 text-zinc-400 transition hover:border-white/20 hover:bg-white/5 hover:text-zinc-100 disabled:cursor-not-allowed disabled:opacity-30"
              aria-label="Clear conversation"
              title="Clear conversation"
            >
              <TrashIcon className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-2.5 py-2 text-xs font-medium text-zinc-300 transition hover:border-white/20 hover:bg-white/[0.07] hover:text-zinc-100"
              title={
                fullyReady
                  ? "LLM and web search configured"
                  : "Configure LLM provider and web search"
              }
            >
              <SettingsIcon className="h-4 w-4" />
              <span className="hidden sm:inline">Settings</span>
              <span
                className={`h-2 w-2 rounded-full ${
                  fullyReady
                    ? "bg-emerald-400"
                    : llmReady || searchReady
                      ? "bg-amber-400"
                      : "bg-rose-400"
                }`}
              />
            </button>
          </div>
        </div>
      </header>

      <main className="relative z-10 mx-auto flex min-h-0 w-full max-w-5xl flex-1 flex-col px-3 sm:px-6">
        <div className="min-h-0 flex-1 overflow-y-auto py-5 sm:py-7">
          {messages.length === 0 && !pending && !review ? (
            <EmptyState
              llmReady={llmReady}
              searchReady={searchReady}
              llmLabel={llmLabel}
              modelLabel={settings.llm.model || "No model set"}
              searchLabel={searchLabel}
              onOpenSettings={() => setSettingsOpen(true)}
              onExample={(text) => setDraft(text)}
            />
          ) : (
            <div className="space-y-5 sm:space-y-6">
              {messages.map((message) => (
                <ChatMessageView key={message.id} message={message} />
              ))}

              {pending && (
                <div className="flex items-start gap-2.5 sm:gap-3">
                  <HelperAvatar tone="busy" />
                  <div className="min-w-0 max-w-2xl rounded-3xl rounded-tl-lg border border-white/10 bg-zinc-900/60 px-4 py-3">
                    <div className="text-sm text-zinc-200">{pending.label}</div>
                    {pending.detail && (
                      <p className="mt-1 break-words text-xs text-zinc-500">{pending.detail}</p>
                    )}
                    {pending.progress && (
                      <div className="mt-2.5 flex items-center gap-2">
                        <div className="h-1 w-44 overflow-hidden rounded-full bg-white/10">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-amber-400 to-orange-400 transition-all"
                            style={{
                              width: `${Math.max(
                                4,
                                Math.round(
                                  (pending.progress.current / Math.max(1, pending.progress.total)) * 100,
                                ),
                              )}%`,
                            }}
                          />
                        </div>
                        <span className="font-mono text-[10px] text-zinc-500">
                          {pending.progress.current}/{pending.progress.total}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {review && (
                <ReviewCard
                  review={review}
                  onChange={setReview}
                  onCancel={() => setReview(null)}
                  onConfirm={handleReviewConfirm}
                />
              )}
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        <div className="shrink-0 pb-3 pt-1 sm:pb-5">
          <Composer
            value={draft}
            onChange={setDraft}
            images={images}
            onImagesChange={setImages}
            onSend={() => void handleSend()}
            disabled={reviewActive}
            busy={pendingActive}
            placeholder={
              pendingActive
                ? "Researching…"
                : reviewActive
                  ? "Confirm the lineup above to continue…"
                  : "Share your hero and the enemy team…"
            }
          />
        </div>
      </main>

      <SettingsDialog
        open={settingsOpen}
        settings={settings}
        onClose={() => setSettingsOpen(false)}
        onSettingsChange={(next: AppSettings) => saveSettings(next)}
      />
    </div>
  );
}
