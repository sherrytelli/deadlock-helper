import { getEffectiveBaseUrl, getProviderMeta, isLLMConfigured } from "./providers";
import type { ChatTurn, LLMSettings } from "./types";

export class LLMError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "LLMError";
  }
}

interface RequestOptions {
  json?: boolean;
  maxTokens?: number;
  signal?: AbortSignal;
}

function parseDataUrl(dataUrl: string): { mimeType: string; data: string } {
  const match = /^data:([^;,]+);base64,([\s\S]+)$/.exec(dataUrl);
  if (!match) {
    throw new LLMError("An attached image is not a valid base64 data URL.");
  }
  return { mimeType: match[1], data: match[2] };
}

function openAiEndpoint(base: string): string {
  return base.endsWith("/chat/completions") ? base : `${base}/chat/completions`;
}

function anthropicEndpoint(base: string): string {
  if (base.endsWith("/messages")) return base;
  if (base.endsWith("/v1")) return `${base}/messages`;
  return `${base}/v1/messages`;
}

function googleEndpoint(base: string, model: string): string {
  const encoded = encodeURIComponent(model);
  if (base.endsWith("/v1beta") || base.endsWith("/v1") || base.endsWith("/models")) {
    return `${base}/models/${encoded}:generateContent`.replace("/models/models/", "/models/");
  }
  if (/\/v1beta?\/.+/.test(base)) {
    return `${base}/models/${encoded}:generateContent`;
  }
  return `${base}/v1beta/models/${encoded}:generateContent`;
}

function buildOpenAiRequest(
  settings: LLMSettings,
  turns: ChatTurn[],
): Record<string, unknown> {
  const messages = turns.map((turn) => {
    if (turn.images?.length && turn.role === "user") {
      return {
        role: turn.role,
        content: [
          { type: "text", text: turn.text },
          ...turn.images.map((url) => ({
            type: "image_url",
            image_url: { url },
          })),
        ],
      };
    }
    return { role: turn.role, content: turn.text };
  });

  return {
    model: settings.model.trim(),
    messages,
  };
}

function buildAnthropicRequest(
  settings: LLMSettings,
  turns: ChatTurn[],
  options: RequestOptions,
): Record<string, unknown> {
  const system = turns
    .filter((turn) => turn.role === "system")
    .map((turn) => turn.text)
    .join("\n\n");

  const messages = turns
    .filter((turn) => turn.role !== "system")
    .map((turn) => {
      if (turn.images?.length && turn.role === "user") {
        return {
          role: "user",
          content: [
            ...turn.images.map((dataUrl) => {
              const { mimeType, data } = parseDataUrl(dataUrl);
              return {
                type: "image",
                source: { type: "base64", media_type: mimeType, data },
              };
            }),
            { type: "text", text: turn.text },
          ],
        };
      }
      return { role: turn.role, content: turn.text };
    });

  return {
    model: settings.model.trim(),
    max_tokens: options.maxTokens ?? 8000,
    ...(system ? { system } : {}),
    messages,
  };
}

function buildGoogleRequest(
  turns: ChatTurn[],
  options: RequestOptions,
): Record<string, unknown> {
  const system = turns
    .filter((turn) => turn.role === "system")
    .map((turn) => turn.text)
    .join("\n\n");

  const contents = turns
    .filter((turn) => turn.role !== "system")
    .map((turn) => {
      const parts: Array<Record<string, unknown>> = [];
      for (const dataUrl of turn.images ?? []) {
        const { mimeType, data } = parseDataUrl(dataUrl);
        parts.push({ inline_data: { mime_type: mimeType, data } });
      }
      parts.push({ text: turn.text });
      return {
        role: turn.role === "assistant" ? "model" : "user",
        parts,
      };
    });

  return {
    ...(system ? { systemInstruction: { parts: [{ text: system }] } } : {}),
    contents,
    generationConfig: {
      temperature: 0.2,
      maxOutputTokens: options.maxTokens ?? 8192,
      ...(options.json ? { responseMimeType: "application/json" } : {}),
    },
  };
}

async function postJson(
  url: string,
  headers: Record<string, string>,
  body: Record<string, unknown>,
  label: string,
  signal?: AbortSignal,
): Promise<Response> {
  let response: Response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers },
      body: JSON.stringify(body),
      signal,
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      throw new LLMError("The request was cancelled or timed out.");
    }
    throw new LLMError(
      `Could not reach ${label}. Check your connection and base URL. If the URL is correct, the provider or proxy may be blocking browser (CORS) requests — try a CORS-enabled endpoint or a custom base URL.`,
    );
  }
  if (!response.ok) {
    throw new LLMError(await formatHttpError(response, label));
  }
  return response;
}

async function formatHttpError(response: Response, label: string): Promise<string> {
  const raw = await response.text().catch(() => "");
  let detail = raw.trim();
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const error = parsed.error as Record<string, unknown> | string | undefined;
    if (typeof error === "string") detail = error;
    else if (error && typeof error.message === "string") detail = error.message;
    else if (typeof parsed.message === "string") detail = parsed.message;
    else if (typeof parsed.detail === "string") detail = parsed.detail;
  } catch {
    // Keep raw body.
  }
  return `${label} request failed (${response.status}): ${
    detail.slice(0, 700) || response.statusText || "Unknown error"
  }`;
}

function parseOpenAiText(data: unknown): string {
  const choice = (data as { choices?: Array<Record<string, unknown>> }).choices?.[0];
  const message = choice?.message as { content?: unknown } | undefined;
  const content = message?.content;
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content
      .map((part) => {
        if (typeof part === "string") return part;
        if (part && typeof part === "object" && "text" in part) {
          return String((part as { text?: unknown }).text ?? "");
        }
        return "";
      })
      .join("");
  }
  if (typeof choice?.text === "string") return choice.text;
  return "";
}

function parseAnthropicText(data: unknown): string {
  const content = (data as { content?: Array<Record<string, unknown>> }).content;
  if (!Array.isArray(content)) return "";
  return content
    .filter((block) => block.type === "text")
    .map((block) => String(block.text ?? ""))
    .join("");
}

function parseGoogleText(data: unknown): string {
  const payload = data as {
    promptFeedback?: { blockReason?: string };
    candidates?: Array<{
      finishReason?: string;
      content?: { parts?: Array<{ text?: string; thought?: boolean }> };
    }>;
  };
  if (payload.promptFeedback?.blockReason) {
    throw new LLMError(
      `Google Gemini blocked the request (${payload.promptFeedback.blockReason}).`,
    );
  }
  const candidate = payload.candidates?.[0];
  if (!candidate) return "";
  return (candidate.content?.parts ?? [])
    .filter((part) => !part.thought)
    .map((part) => part.text ?? "")
    .join("");
}

function ensureText(text: string, label: string): string {
  const trimmed = text.trim();
  if (!trimmed) {
    throw new LLMError(`${label} returned an empty response. Try another model or retry the request.`);
  }
  return trimmed;
}

export async function callLLM(
  settings: LLMSettings,
  turns: ChatTurn[],
  options: RequestOptions = {},
): Promise<string> {
  if (!isLLMConfigured(settings)) {
    throw new LLMError(
      "Your LLM provider is not fully configured. Add an API key (if required), model, and base URL in Settings.",
    );
  }

  const meta = getProviderMeta(settings.provider);
  const base = getEffectiveBaseUrl(settings);
  const model = settings.model.trim();
  let response: Response;

  if (meta.protocol === "anthropic") {
    response = await postJson(
      anthropicEndpoint(base),
      {
        "x-api-key": settings.apiKey.trim(),
        "anthropic-version": "2023-06-01",
        "anthropic-dangerous-direct-browser-access": "true",
      },
      buildAnthropicRequest(settings, turns, options),
      meta.label,
      options.signal,
    );
    const data = await response.json().catch(() => null);
    return ensureText(parseAnthropicText(data), meta.label);
  }

  if (meta.protocol === "google") {
    response = await postJson(
      googleEndpoint(base, model),
      { "x-goog-api-key": settings.apiKey.trim() },
      buildGoogleRequest(turns, options),
      meta.label,
      options.signal,
    );
    const data = await response.json().catch(() => null);
    return ensureText(parseGoogleText(data), meta.label);
  }

  const headers: Record<string, string> = {};
  if (settings.apiKey.trim()) {
    headers.Authorization = `Bearer ${settings.apiKey.trim()}`;
  }
  if (settings.provider === "openrouter") {
    headers["X-Title"] = "Deadlock Helper";
  }
  response = await postJson(
    openAiEndpoint(base),
    headers,
    buildOpenAiRequest(settings, turns),
    meta.label,
    options.signal,
  );
  const data = await response.json().catch(() => null);
  return ensureText(parseOpenAiText(data), meta.label);
}

export async function testLLMConnection(settings: LLMSettings): Promise<string> {
  const reply = await callLLM(
    settings,
    [
      {
        role: "system",
        text: "You are a connection tester. Reply with one short word.",
      },
      { role: "user", text: "Reply with: OK" },
    ],
    { maxTokens: 32 },
  );
  return reply.slice(0, 120);
}
