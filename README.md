# Deadlock Helper

A frontend-only Deadlock matchup assistant. Tell it which hero you are playing and which heroes are on the enemy team (text, screenshot, or both), and it returns:

1. **Build 1, Build 2, Build 3** — three popular builds with Early Game, Mid Game, and End Game item purchase order.
2. **Enemy counters** — items and tactics for each enemy hero.

All LLM and web-search calls happen **directly from the browser**. There is no backend, database, API route, or server action, and API keys are stored only in the browser's `localStorage`.

## Stack

- Next.js 16 (App Router) with `output: "export"` — `npm run build` emits a static site to `out/`
- React 19 + TypeScript
- Tailwind CSS v4 (via `@tailwindcss/turbopack`)

## Commands

```bash
npm install
npm run dev        # local development server
npm run lint       # ESLint
npm run typecheck  # tsc --noEmit
npm run build      # static export to out/
```

Serve `out/` with any static file host.

## Configuration (in-app Settings)

Open **Settings** in the top-right corner.

### LLM provider

Built-in providers: OpenRouter, OpenAI, Anthropic, Google Gemini, Groq, Mistral, Ollama (local), and Custom OpenAI-compatible.

- Choose the provider, API key, base URL (optional for built-ins), and model.
- Custom base URL overrides the provider default. This works for proxies, LM Studio, vLLM, or any OpenAI-compatible endpoint.
- Use **Test LLM** to check connectivity.
- Browser CORS applies: if a provider blocks browser requests, use a CORS-enabled endpoint/proxy or a custom base URL.

### Web search

Two options:

- **Remote MCP server** — URL, optional bearer token, optional tool name override. The app connects over MCP Streamable HTTP (`POST`, JSON or SSE responses), lists tools, picks a search tool automatically, and calls it with each query.
- **Direct search API** — Tavily, Exa, Brave Search, or Serper with a user-provided key.

Search queries target Deadlock build/counter sources such as `tracklock.gg`, `deadlock.gg`, `deadlocklabs.gg`, and community guides. Use **Test search** to verify the connection.

## How it works

1. A message is sent to the selected LLM to extract the player's hero and enemy heroes from text/screenshots.
2. If screenshots were used, the extracted lineup is shown in an editable review card before continuing. If the model cannot handle images, the user can enter heroes manually.
3. The app runs web searches for hero builds and for each enemy counter.
4. Search results are passed to the LLM with a strict JSON schema prompt. The response is normalized client-side:
   - at least 3 builds;
   - every build must have Early/Mid/End Game phases with ordered items;
   - only source URLs returned by search are kept.
5. Results are rendered in chat as Build 1/2/3 followed by enemy counters.

## Source layout

- `src/app/page.tsx` — entry page
- `src/components/DeadlockHelper.tsx` — chat orchestration, state, and workflow
- `src/components/` — settings dialog, composer, screenshot review, guide rendering
- `src/lib/providers.ts` — provider presets and configuration helpers
- `src/lib/llm.ts` — protocol adapters for OpenAI-compatible, Anthropic, and Google Gemini APIs
- `src/lib/search.ts` — direct search providers and search orchestration
- `src/lib/mcp.ts` — Streamable HTTP MCP client and search-tool argument mapping
- `src/lib/deadlock.ts` — extraction/analysis prompts, query building, JSON parsing/normalization
- `src/lib/storage.ts` — `localStorage`-backed settings store (`useSettings`)
- `src/lib/images.ts` — screenshot reading/downscaling

## Security and limitations

- API keys and MCP tokens are stored in `localStorage` (`deadlock-helper:settings:v1`) and sent from the browser directly to the configured services.
- Search and LLM endpoints must permit browser CORS requests.
- Build data depends on the configured search provider and the selected LLM's ability to follow the JSON schema; sources are shown with each guide for verification.
