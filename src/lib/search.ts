import {
  McpClient,
  McpError,
  buildSearchToolArgs,
  pickSearchTool,
  type McpTool,
} from "./mcp";
import { getSearchProviderMeta, isSearchConfigured } from "./providers";
import type { SearchResult, SearchSettings } from "./types";

export class SearchError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SearchError";
  }
}

export type SearchProgress = (message: string, current: number, total: number) => void;

const MAX_RESULTS_PER_QUERY = 5;
const MAX_TOTAL_RESULTS = 24;
const CONTENT_LIMIT = 2200;

function truncate(text: string, limit: number): string {
  const clean = text.replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
  return clean.length > limit ? `${clean.slice(0, limit)}…` : clean;
}

function stripHtml(value: string): string {
  return value
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim();
}

function asString(value: unknown): string {
  return typeof value === "string" ? value : "";
}

async function fetchJson(
  url: string,
  init: RequestInit,
  label: string,
): Promise<Record<string, unknown>> {
  let response: Response;
  try {
    response = await fetch(url, init);
  } catch {
    throw new SearchError(
      `Could not reach ${label}. Check your connection. If the URL is valid, the service may be blocking browser (CORS) requests — try a remote MCP server or another search provider.`,
    );
  }
  if (!response.ok) {
    const body = await response.text().catch(() => "");
    let detail = body.trim();
    try {
      const parsed = JSON.parse(body) as Record<string, unknown>;
      const error = parsed.error as Record<string, unknown> | string | undefined;
      if (typeof error === "string") detail = error;
      else if (error && typeof error.message === "string") detail = error.message;
      else if (typeof parsed.message === "string") detail = parsed.message;
      else if (typeof parsed.detail === "string") detail = parsed.detail;
    } catch {
      // Keep raw body.
    }
    throw new SearchError(
      `${label} search failed (${response.status}): ${
        detail.slice(0, 500) || response.statusText || "Unknown error"
      }`,
    );
  }
  const data = (await response.json().catch(() => null)) as Record<string, unknown> | null;
  if (!data) throw new SearchError(`${label} returned an invalid response.`);
  return data;
}

async function searchTavily(query: string, apiKey: string): Promise<SearchResult[]> {
  const data = await fetchJson(
    "https://api.tavily.com/search",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        api_key: apiKey,
        query,
        search_depth: "advanced",
        max_results: MAX_RESULTS_PER_QUERY,
        include_answer: false,
        include_raw_content: true,
      }),
    },
    "Tavily",
  );
  const rows = Array.isArray(data.results) ? data.results : [];
  return rows
    .map((row): SearchResult => {
      const item = row as Record<string, unknown>;
      const snippet = stripHtml(asString(item.content));
      const raw = stripHtml(asString(item.raw_content));
      const combined =
        snippet && raw && !raw.includes(snippet)
          ? `${snippet}\n\n${truncate(raw, 1400)}`
          : snippet || raw;
      return {
        title: asString(item.title) || "Untitled result",
        url: asString(item.url),
        content: truncate(combined, CONTENT_LIMIT),
      };
    })
    .filter((result) => result.url || result.content);
}

async function searchExa(query: string, apiKey: string): Promise<SearchResult[]> {
  const data = await fetchJson(
    "https://api.exa.ai/search",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
      },
      body: JSON.stringify({
        query,
        type: "auto",
        numResults: MAX_RESULTS_PER_QUERY,
        contents: { text: { maxCharacters: CONTENT_LIMIT } },
      }),
    },
    "Exa",
  );
  const rows = Array.isArray(data.results) ? data.results : [];
  return rows
    .map((row): SearchResult => {
      const item = row as Record<string, unknown>;
      const highlights = Array.isArray(item.highlights)
        ? item.highlights.map((entry) => asString(entry)).join("\n")
        : "";
      const content =
        asString(item.text) || asString(item.summary) || highlights || asString(item.snippet);
      return {
        title: asString(item.title) || "Untitled result",
        url: asString(item.url),
        content: truncate(content, CONTENT_LIMIT),
      };
    })
    .filter((result) => result.url || result.content);
}

async function searchBrave(query: string, apiKey: string): Promise<SearchResult[]> {
  const params = new URLSearchParams({
    q: query,
    count: String(MAX_RESULTS_PER_QUERY),
    text_decorations: "false",
  });
  const data = await fetchJson(
    `https://api.search.brave.com/res/v1/web/search?${params.toString()}`,
    {
      method: "GET",
      headers: {
        Accept: "application/json",
        "X-Subscription-Token": apiKey,
      },
    },
    "Brave Search",
  );
  const web = (data.web as { results?: unknown[] } | undefined) ?? {};
  const rows = Array.isArray(web.results) ? web.results : [];
  return rows
    .map((row): SearchResult => {
      const item = row as Record<string, unknown>;
      const extras = Array.isArray(item.extra_snippets)
        ? item.extra_snippets.map((entry) => asString(entry)).join(" ")
        : "";
      const description = stripHtml(asString(item.description));
      return {
        title: stripHtml(asString(item.title)) || "Untitled result",
        url: asString(item.url),
        content: truncate(
          [description, stripHtml(extras)].filter(Boolean).join(" "),
          CONTENT_LIMIT,
        ),
      };
    })
    .filter((result) => result.url || result.content);
}

async function searchSerper(query: string, apiKey: string): Promise<SearchResult[]> {
  const data = await fetchJson(
    "https://google.serper.dev/search",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-API-KEY": apiKey,
      },
      body: JSON.stringify({ q: query, num: MAX_RESULTS_PER_QUERY }),
    },
    "Serper",
  );
  const rows = Array.isArray(data.organic) ? data.organic : [];
  return rows
    .map((row): SearchResult => {
      const item = row as Record<string, unknown>;
      return {
        title: stripHtml(asString(item.title)) || "Untitled result",
        url: asString(item.link),
        content: truncate(stripHtml(asString(item.snippet)), CONTENT_LIMIT),
      };
    })
    .filter((result) => result.url || result.content);
}

async function searchDirect(query: string, settings: SearchSettings): Promise<SearchResult[]> {
  const apiKey = settings.apiKey.trim();
  switch (settings.provider) {
    case "tavily":
      return searchTavily(query, apiKey);
    case "exa":
      return searchExa(query, apiKey);
    case "brave":
      return searchBrave(query, apiKey);
    case "serper":
      return searchSerper(query, apiKey);
    default:
      throw new SearchError("Unsupported search provider.");
  }
}

function toText(value: unknown): string {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return value.map((entry) => toText(entry)).join("\n");
  if (value && typeof value === "object") {
    try {
      return JSON.stringify(value, null, 2);
    } catch {
      return "";
    }
  }
  return "";
}

function extractResultsFromUnknown(value: unknown, depth = 0): SearchResult[] {
  if (depth > 5 || value == null) return [];
  if (Array.isArray(value)) {
    return value.flatMap((entry) => extractResultsFromUnknown(entry, depth + 1));
  }
  if (typeof value !== "object") return [];
  const obj = value as Record<string, unknown>;

  const urlCandidates = [obj.url, obj.link, obj.href, obj.uri, obj.source_url];
  const url =
    urlCandidates.find(
      (candidate): candidate is string =>
        typeof candidate === "string" && /^https?:\/\//i.test(candidate),
    ) ?? "";

  if (url) {
    const contentParts = [
      asString(obj.content),
      asString(obj.text),
      asString(obj.snippet),
      asString(obj.description),
      asString(obj.summary),
      asString(obj.raw_content),
      asString(obj.markdown),
      Array.isArray(obj.highlights) ? toText(obj.highlights) : "",
    ].filter(Boolean);
    const title =
      asString(obj.title) ||
      asString(obj.name) ||
      asString(obj.heading) ||
      asString(obj.text).slice(0, 90) ||
      url;
    return [
      {
        title: stripHtml(title),
        url,
        content: truncate(stripHtml(contentParts.join("\n\n")), CONTENT_LIMIT),
      },
    ];
  }

  const nestedKeys = [
    "results",
    "items",
    "data",
    "web",
    "hits",
    "documents",
    "organic",
    "output",
    "searchResults",
  ];
  for (const key of nestedKeys) {
    if (key in obj) {
      const nested = extractResultsFromUnknown(obj[key], depth + 1);
      if (nested.length) return nested;
    }
  }
  return [];
}

function extractFromPlainText(text: string, toolName: string): SearchResult[] {
  const trimmed = text.trim();
  if (!trimmed) return [];

  if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
    try {
      const parsed = extractResultsFromUnknown(JSON.parse(trimmed));
      if (parsed.length) return parsed;
    } catch {
      // Not JSON; continue as plain text.
    }
  }

  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(trimmed);
  if (fenced) {
    try {
      const parsed = extractResultsFromUnknown(JSON.parse(fenced[1]));
      if (parsed.length) return parsed;
    } catch {
      // Continue as plain text.
    }
  }

  const urlPattern = /https?:\/\/[^\s<>"'`)\]]+/g;
  const containsUrl = (value: string) => /https?:\/\//.test(value);
  const lines = trimmed.split(/\r?\n/);
  const results: SearchResult[] = [];
  const seen = new Set<string>();

  for (let index = 0; index < lines.length; index += 1) {
    const match = lines[index].match(urlPattern);
    if (!match) continue;
    const url = match[0].replace(/[.,;:!?]+$/, "");
    if (seen.has(url)) continue;
    seen.add(url);

    const sameLineTitle = lines[index]
      .replace(urlPattern, "")
      .replace(/^[\s\-*#>\d.\[\]]+/, "")
      .replace(/[()]+/g, "")
      .trim();
    const previousLine = index > 0 ? lines[index - 1].replace(/^[\s\-*#>\d.\[\]]+/, "").trim() : "";
    const title =
      (sameLineTitle && !sameLineTitle.startsWith("http") ? sameLineTitle : "") ||
      (previousLine && !containsUrl(previousLine) ? previousLine : "") ||
      `Result ${results.length + 1}`;

    const contentLines: string[] = [];
    for (let cursor = index; cursor < lines.length && cursor < index + 15; cursor += 1) {
      if (cursor > index && containsUrl(lines[cursor])) break;
      contentLines.push(lines[cursor]);
    }
    results.push({
      title: stripHtml(title).slice(0, 160),
      url,
      content: truncate(contentLines.join("\n"), CONTENT_LIMIT),
    });
    if (results.length >= MAX_RESULTS_PER_QUERY) break;
  }

  if (results.length) return results;
  return [
    {
      title: `${toolName} result`,
      url: "",
      content: truncate(trimmed, 6000),
    },
  ];
}

function extractMcpResults(rawResult: unknown, toolName: string): SearchResult[] {
  if (!rawResult || typeof rawResult !== "object") {
    return extractFromPlainText(toText(rawResult), toolName);
  }
  const result = rawResult as {
    content?: Array<{ type?: string; text?: string }>;
    structuredContent?: unknown;
    isError?: boolean;
  };

  const textBlocks = (result.content ?? [])
    .filter((block) => block && block.type === "text" && typeof block.text === "string")
    .map((block) => block.text as string);

  if (result.isError) {
    throw new SearchError(
      `MCP search tool returned an error: ${truncate(textBlocks.join("\n"), 500) || "Unknown error"}`,
    );
  }

  if (result.structuredContent !== undefined) {
    const structured = extractResultsFromUnknown(result.structuredContent);
    if (structured.length) return structured;
    const structuredText = toText(result.structuredContent);
    if (structuredText) textBlocks.push(structuredText);
  }

  const combinedText = textBlocks.join("\n\n");
  return extractFromPlainText(combinedText, toolName);
}

function normalizeUrl(url: string): string {
  return url.trim().replace(/#.*$/, "").replace(/\/+$/, "").toLowerCase();
}

function dedupeResults(results: SearchResult[]): SearchResult[] {
  const seen = new Set<string>();
  const output: SearchResult[] = [];
  for (const result of results) {
    const key = result.url
      ? `url:${normalizeUrl(result.url)}`
      : `text:${result.title.toLowerCase()}:${result.content.slice(0, 80).toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    output.push(result);
    if (output.length >= MAX_TOTAL_RESULTS) break;
  }
  return output;
}

async function runMcpSearches(
  queries: string[],
  settings: SearchSettings,
  onProgress?: SearchProgress,
): Promise<{ results: SearchResult[]; warnings: string[] }> {
  const client = new McpClient(settings.mcpUrl, settings.mcpToken);
  const warnings: string[] = [];
  const results: SearchResult[] = [];
  let tool: McpTool;

  try {
    onProgress?.("Connecting to MCP server…", 0, queries.length);
    await client.initialize();
    const tools = await client.listTools();
    tool = pickSearchTool(tools, settings.mcpToolName);
  } catch (error) {
    if (error instanceof McpError) throw new SearchError(error.message);
    throw error;
  }

  let failures = 0;
  for (let index = 0; index < queries.length; index += 1) {
    const query = queries[index];
    onProgress?.(
      `MCP ${tool.name} (${index + 1}/${queries.length}): ${query.slice(0, 70)}`,
      index + 1,
      queries.length,
    );
    try {
      const raw = await client.callTool(tool.name, buildSearchToolArgs(tool, query, MAX_RESULTS_PER_QUERY));
      const parsed = extractMcpResults(raw, tool.name);
      results.push(...parsed);
    } catch (error) {
      failures += 1;
      const message = error instanceof Error ? error.message : String(error);
      warnings.push(`MCP query failed: ${message}`);
      if (failures === queries.length) {
        throw new SearchError(message);
      }
    }
  }
  return { results: dedupeResults(results), warnings };
}

export async function runWebSearches(
  queries: string[],
  settings: SearchSettings,
  onProgress?: SearchProgress,
): Promise<{ results: SearchResult[]; warnings: string[] }> {
  if (!queries.length) return { results: [], warnings: [] };
  if (!isSearchConfigured(settings)) {
    throw new SearchError(
      "Web search is not configured. Add a search provider or MCP server URL in Settings.",
    );
  }

  if (settings.provider === "mcp") {
    return runMcpSearches(queries, settings, onProgress);
  }

  const label = getSearchProviderMeta(settings.provider).label;
  const results: SearchResult[] = [];
  const warnings: string[] = [];
  let failures = 0;

  for (let index = 0; index < queries.length; index += 1) {
    const query = queries[index];
    onProgress?.(
      `${label} (${index + 1}/${queries.length}): ${query.slice(0, 70)}`,
      index + 1,
      queries.length,
    );
    try {
      results.push(...(await searchDirect(query, settings)));
    } catch (error) {
      failures += 1;
      const message = error instanceof Error ? error.message : String(error);
      warnings.push(message);
      if (failures === queries.length) throw error;
    }
  }

  return { results: dedupeResults(results), warnings };
}

export async function testSearchConnection(settings: SearchSettings): Promise<string> {
  const { results } = await runWebSearches(
    ["Deadlock Haze build items tracklock.gg"],
    settings,
  );
  if (!results.length) {
    throw new SearchError("The search worked but returned no results.");
  }
  return `Connected — ${results.length} result${results.length === 1 ? "" : "s"}. Top result: ${
    results[0].title
  }`;
}
