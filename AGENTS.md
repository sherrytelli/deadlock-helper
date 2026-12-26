<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

# Deadlock Helper — Agent Notes

## Architecture

- **Frontend-only** Next.js 16 App Router static export (`output: "export"`, build emits `out/`). No API routes, server actions, databases, or server-side state. Do not move LLM/search calls server-side.
- Entry flow: `src/app/page.tsx` → `src/components/DeadlockHelper.tsx` (chat/workflow orchestration).
- `src/lib/providers.ts`: provider/search presets and config predicates.
- `src/lib/llm.ts`: browser fetch adapters for OpenAI-compatible (`/chat/completions`), Anthropic (`/v1/messages`), and Google Gemini (`generateContent`). Anthropic needs `anthropic-dangerous-direct-browser-access: true`; already set.
- `src/lib/search.ts` + `src/lib/mcp.ts`: direct search providers (Tavily/Exa/Brave/Serper) and a custom MCP Streamable HTTP client (JSON or SSE responses, `tools/list` → auto-pick search tool → `tools/call`). Only Streamable HTTP is supported; legacy SSE transport is not.
- `src/lib/deadlock.ts`: extraction prompt, search-query builder, analysis JSON schema prompt, loose JSON parsing, and `normalizeGuide`. It enforces ≥3 builds and non-empty ordered items per phase, and filters source URLs to those actually returned by search.
- `src/lib/storage.ts`: settings are persisted in `localStorage` key `deadlock-helper:settings:v1` and read through `useSettings()` (`useSyncExternalStore`). Keep settings access in this store.
- `src/lib/images.ts`: screenshot data-URL reading/downscaling.
- `src/components/`: UI. `GuideView.tsx` renders Build 1/2/3 then enemy counters; `ReviewCard.tsx` handles editable extraction confirmation for screenshots.

## Commands / verification

```bash
npm run lint
npm run typecheck
npm run build    # must succeed; verifies static export to out/
```

Run all three before finishing. Do not re-add `cacheComponents` or `partialPrefetching` to `next.config.ts`; they are incompatible with `output: "export"`.

## Gotchas

- ESLint enforces `react-hooks/set-state-in-effect`. Do not load localStorage or reset test state in `useEffect` with `setState`. Use the external store in `storage.ts` and signature-keyed test state in `SettingsDialog.tsx`.
- LLM/search requests are direct browser `fetch` calls, so provider/search services must allow CORS. Error messages intentionally mention CORS/proxy options.
- Keep provider API keys out of logs and errors. Settings live only in browser storage; all provider adapters accept custom base URLs.
- Extraction and guide generation are two separate LLM phases. Screenshot input requires a vision-capable model; failure must fall back to `ReviewCard` manual entry (and the review card must always be shown after screenshot extraction).
- `GuideView` displays the first 3 normalized builds; `normalizeGuide` allows extra builds, but the UI contract is Build 1, Build 2, Build 3 followed by counters.
- `next dev` rewrites the two `BEGIN:nextjs-*` blocks in this file; keep them in commits. See bundled docs in `node_modules/next/dist/docs/` for Next 16 API changes.
- Important UI behaviors: empty state CTA opens Settings when unconfigured; auto-scroll only reacts to message/pending/review transitions (not initial mount or typing); composer disables while pending/reviewing; screenshot paste/drop/file upload supports up to 4 images.
