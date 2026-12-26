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

## Docker deployment with Caddy

The repository includes a two-container production setup:

- `app` — multi-stage build compiles the Next.js static export and serves `out/` with `nginx-unprivileged` on internal port `8080`. It is not exposed to the host.
- `caddy` — terminates TLS on ports `80`/`443` and reverse-proxies to `app:8080` using the `DOMAIN` and `ACME_EMAIL` environment variables. Caddy obtains and renews HTTPS certificates automatically.

```text
Internet -> Caddy (:80/:443, TLS) -> app:8080 (nginx serving out/)
```

### First start

Requirements:

- A public domain whose `A`/`AAAA` DNS record points to this Docker host.
- Inbound `80/tcp`, `443/tcp`, and ideally `443/udp` (HTTP/3) allowed in the firewall.
- No other service already bound to ports `80` or `443`.

```bash
cp .env.example .env
# edit .env and set DOMAIN=your-public-domain.com and ACME_EMAIL=you@example.com

docker compose up -d --build
docker compose logs -f caddy
```

Verify:

```bash
curl -I https://your-public-domain.com
```

### Updating

After code changes, rebuild the app container:

```bash
docker compose up -d --build app
```

After changing `DOMAIN` in `.env`, recreate Caddy:

```bash
docker compose up -d --force-recreate caddy
```

Validate the Caddy config:

```bash
docker compose exec caddy caddy validate --config /etc/caddy/Caddyfile
```

### Notes

- Certificates and Caddy state live in the `caddy_data` and `caddy_config` volumes. Keep `caddy_data` to avoid re-issuing certificates.
- The `app` image build needs network access because `next/font/google` fetches fonts during `npm run build`.
- Settings are stored in browser `localStorage`, which is scoped to the origin. Moving from `http://localhost:3000` to `https://your-domain` means users must re-enter API keys/search credentials.
- The app container needs no runtime environment variables; all configuration lives in the browser.
- Since the app makes LLM/search/MCP requests directly from the browser, Caddy only proxies the static files. Provider CORS rules still apply.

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
