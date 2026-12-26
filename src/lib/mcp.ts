export class McpError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "McpError";
  }
}

export interface McpTool {
  name: string;
  description?: string;
  inputSchema?: {
    type?: string;
    properties?: Record<string, Record<string, unknown>>;
    required?: string[];
  };
}

interface JsonRpcResponse {
  jsonrpc?: string;
  id?: number | string | null;
  result?: unknown;
  error?: {
    code?: number;
    message?: string;
    data?: unknown;
  };
}

const DEFAULT_PROTOCOL_VERSION = "2025-06-18";
const REQUEST_TIMEOUT_MS = 60_000;

export class McpClient {
  private readonly url: string;
  private readonly token: string;
  private sessionId = "";
  private protocolVersion = "";
  private nextId = 1;
  private initialized = false;

  constructor(url: string, token = "") {
    this.url = url.trim();
    this.token = token.trim();
  }

  private headers(): Record<string, string> {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
    };
    if (this.token) headers.Authorization = `Bearer ${this.token}`;
    if (this.sessionId) headers["Mcp-Session-Id"] = this.sessionId;
    if (this.protocolVersion) headers["MCP-Protocol-Version"] = this.protocolVersion;
    return headers;
  }

  private async request(payload: Record<string, unknown>): Promise<unknown> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      let response: Response;
      try {
        response = await fetch(this.url, {
          method: "POST",
          headers: this.headers(),
          body: JSON.stringify(payload),
          signal: controller.signal,
        });
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") {
          throw new McpError("The MCP server timed out or cancelled the request.");
        }
        throw new McpError(
          "Could not reach the MCP server. Check the URL, your network, and whether the server allows browser (CORS) requests.",
        );
      }

      const session = response.headers.get("mcp-session-id");
      if (session) this.sessionId = session;

      if (!response.ok) {
        const body = await response.text().catch(() => "");
        throw new McpError(
          `MCP server returned HTTP ${response.status}: ${
            body.trim().slice(0, 500) || response.statusText || "Unknown error"
          }`,
        );
      }

      const isNotification = !("id" in payload);
      if (isNotification) {
        // Notifications commonly return 202 with no body.
        await response.body?.cancel().catch(() => undefined);
        return undefined;
      }

      const contentType = response.headers.get("content-type") ?? "";
      const expectedId = payload.id;
      if (contentType.includes("text/event-stream")) {
        try {
          const message = await this.readSseResponse(response, expectedId);
          return this.unwrap(message);
        } catch (error) {
          if (error instanceof DOMException && error.name === "AbortError") {
            throw new McpError("The MCP server timed out while streaming a response.");
          }
          throw error;
        }
      }

      const raw = await response.text();
      let parsed: unknown;
      try {
        parsed = raw ? JSON.parse(raw) : null;
      } catch {
        throw new McpError(
          `MCP server returned invalid JSON: ${raw.trim().slice(0, 300) || "(empty)"}`,
        );
      }
      return this.unwrap(parsed);
    } finally {
      clearTimeout(timeout);
    }
  }

  private unwrap(parsed: unknown): unknown {
    if (Array.isArray(parsed)) {
      const match = parsed.find(
        (item) => item && typeof item === "object" && "id" in item,
      ) as JsonRpcResponse | undefined;
      if (match) return this.rpcResult(match);
      return undefined;
    }
    if (parsed && typeof parsed === "object" && "jsonrpc" in parsed) {
      return this.rpcResult(parsed as JsonRpcResponse);
    }
    return parsed;
  }

  private rpcResult(message: JsonRpcResponse): unknown {
    if (message.error) {
      throw new McpError(
        `MCP error${message.error.code ? ` ${message.error.code}` : ""}: ${
          message.error.message ?? "Unknown error"
        }`,
      );
    }
    return message.result;
  }

  private async readSseResponse(response: Response, expectedId: unknown): Promise<unknown> {
    if (!response.body) {
      throw new McpError("MCP server sent an empty event stream.");
    }
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, "\n");
        let boundary = buffer.indexOf("\n\n");
        while (boundary !== -1) {
          const event = buffer.slice(0, boundary);
          buffer = buffer.slice(boundary + 2);
          const message = this.parseSseEvent(event, expectedId);
          if (message !== undefined) {
            await reader.cancel().catch(() => undefined);
            return message;
          }
          boundary = buffer.indexOf("\n\n");
        }
      }
      const trailing = this.parseSseEvent(buffer, expectedId);
      if (trailing !== undefined) return trailing;
      throw new McpError("MCP server closed the event stream without a response.");
    } finally {
      reader.releaseLock();
    }
  }

  private parseSseEvent(event: string, expectedId: unknown): unknown {
    const dataLines = event
      .split("\n")
      .filter((line) => line.startsWith("data:"))
      .map((line) => line.slice(5).trimStart());
    if (!dataLines.length) return undefined;
    const data = dataLines.join("\n").trim();
    if (!data || data === "[DONE]") return undefined;
    let parsed: unknown;
    try {
      parsed = JSON.parse(data);
    } catch {
      return undefined;
    }
    const candidates = Array.isArray(parsed) ? parsed : [parsed];
    for (const candidate of candidates) {
      if (!candidate || typeof candidate !== "object") continue;
      const rpc = candidate as JsonRpcResponse;
      if ("id" in rpc && rpc.id === expectedId) {
        return this.unwrap(rpc);
      }
    }
    return undefined;
  }

  async initialize(): Promise<void> {
    if (this.initialized) return;
    const result = (await this.request({
      jsonrpc: "2.0",
      id: this.nextId++,
      method: "initialize",
      params: {
        protocolVersion: DEFAULT_PROTOCOL_VERSION,
        capabilities: {},
        clientInfo: { name: "deadlock-helper", version: "1.0.0" },
      },
    })) as { protocolVersion?: string } | undefined;

    this.protocolVersion =
      typeof result?.protocolVersion === "string"
        ? result.protocolVersion
        : DEFAULT_PROTOCOL_VERSION;

    await this.request({
      jsonrpc: "2.0",
      method: "notifications/initialized",
      params: {},
    });
    this.initialized = true;
  }

  async listTools(): Promise<McpTool[]> {
    await this.initialize();
    const result = (await this.request({
      jsonrpc: "2.0",
      id: this.nextId++,
      method: "tools/list",
      params: {},
    })) as { tools?: McpTool[] } | undefined;
    return Array.isArray(result?.tools) ? result.tools : [];
  }

  async callTool(name: string, args: Record<string, unknown>): Promise<unknown> {
    await this.initialize();
    return this.request({
      jsonrpc: "2.0",
      id: this.nextId++,
      method: "tools/call",
      params: { name, arguments: args },
    });
  }
}

export function pickSearchTool(tools: McpTool[], preferredName = ""): McpTool {
  if (!tools.length) {
    throw new McpError("The MCP server did not expose any tools.");
  }
  const preferred = preferredName.trim().toLowerCase();
  if (preferred) {
    const match = tools.find((tool) => tool.name.toLowerCase() === preferred);
    if (!match) {
      throw new McpError(
        `MCP tool "${preferredName}" was not found. Available tools: ${tools
          .map((tool) => tool.name)
          .join(", ")}`,
      );
    }
    return match;
  }

  const scored = tools.map((tool, index) => {
    const name = tool.name.toLowerCase();
    const description = (tool.description ?? "").toLowerCase();
    const props = Object.keys(tool.inputSchema?.properties ?? {}).map((key) =>
      key.toLowerCase(),
    );
    let score = 0;
    if (name.includes("search")) score += 6;
    if (description.includes("search")) score += 2;
    if (name.includes("web")) score += 2;
    if (/fetch|extract|crawl|scrape|browse|open_url/i.test(name)) score -= 5;
    if (props.some((prop) => ["query", "q", "search_query", "searchquery"].includes(prop))) {
      score += 3;
    }
    return { tool, score, index };
  });

  scored.sort((a, b) => b.score - a.score || a.index - b.index);
  return scored[0].tool;
}

export function buildSearchToolArgs(
  tool: McpTool,
  query: string,
  maxResults = 5,
): Record<string, unknown> {
  const properties = tool.inputSchema?.properties ?? {};
  const keys = Object.keys(properties);
  if (!keys.length) return { query };

  const preferredQueryKeys = [
    "query",
    "q",
    "search_query",
    "searchQuery",
    "query_or_url",
    "text",
  ];
  const queryKey =
    keys.find((key) => preferredQueryKeys.includes(key)) ??
    keys.find((key) => /query|search/i.test(key)) ??
    keys.find((key) => {
      const type = String(properties[key]?.type ?? "");
      return (type === "string" || !type) && !("enum" in (properties[key] ?? {}));
    }) ??
    keys[0];

  const args: Record<string, unknown> = {};
  const queryType = String(properties[queryKey]?.type ?? "string");
  args[queryKey] = queryType === "array" ? [query] : query;

  for (const key of keys) {
    if (key === queryKey) continue;
    const schema = properties[key] ?? {};
    const type = String(schema.type ?? "");
    if (/^(max_results|maxResults|num_results|numResults|count|limit|top_k|topK|k)$/i.test(key)) {
      args[key] = type === "string" ? String(maxResults) : maxResults;
    }
  }

  for (const required of tool.inputSchema?.required ?? []) {
    if (required in args) continue;
    const schema = properties[required] ?? {};
    if (Array.isArray(schema.enum) && schema.enum.length) {
      args[required] = schema.enum[0];
    } else if (schema.type === "boolean") {
      args[required] = false;
    } else if (schema.type === "number" || schema.type === "integer") {
      args[required] = 1;
    } else if (schema.type === "array") {
      args[required] = [];
    } else if (schema.type === "string") {
      args[required] = query;
    }
  }

  return args;
}
