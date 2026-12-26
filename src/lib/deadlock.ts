import { callLLM } from "./llm";
import type {
  BuildGuide,
  BuildItem,
  BuildPhase,
  ChatTurn,
  CounterItem,
  EnemyCounter,
  GuideBuild,
  HeroExtraction,
  LLMSettings,
  SearchResult,
  SourceLink,
} from "./types";

export class GuideParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "GuideParseError";
  }
}

const KNOWN_HEROES =
  "Abrams, Apollo, Baba, Bebop, Billy, Calico, Celeste, Deadman Danny, Doorman, Drifter, Dynamo, Fathom, Graves, Grey Talon, Haze, Infernus, Ivy, Kelvin, Lady Geist, Lash, McGinnis, Mina, Mirage, Mo & Krill, Nurse Harrow, Paige, Paradox, Pocket, Rat King, Rem, Seven, Shiv, Silver, Sinclair, Solomon, Venator, Victor, Vindicta, Violet, Viscous, Warden, Wraith, Yamato";

function cleanName(value: unknown): string {
  if (typeof value !== "string") return "";
  return value
    .replace(/^[\s"'`*_-]+|[\s"'`*_.,;:!?-]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function dedupeNames(values: string[]): string[] {
  const seen = new Set<string>();
  const output: string[] = [];
  for (const value of values) {
    const name = cleanName(value);
    if (!name) continue;
    const key = name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    output.push(name);
  }
  return output;
}

function heuristicNamesFromText(text: string): HeroExtraction {
  const heroRegex = new RegExp(
    `(?:i(?:'m| am)?\\s+(?:playing|on|using)\\s+|my\\s+hero\\s+is\\s+|playing\\s+)([A-Za-z][A-Za-z '&-]{1,24}?)(?=[.,;\\n]|\\s+(?:and|vs|versus|against|enemy)\\b|$)`,
    "i",
  );
  const heroMatch = text.match(heroRegex);
  let hero = heroMatch ? cleanName(heroMatch[1]) : null;

  let enemies: string[] = [];
  const enemyMatch = text.match(/(?:enemy(?: team)?|enemies|against|vs\.?|versus)\s*(?:is|are|:|-)?\s*(.+)/i);
  if (enemyMatch) {
    enemies = enemyMatch[1]
      .split(/[,;\n]|\band\b/gi)
      .map((name) => cleanName(name))
      .filter(Boolean);
  }

  const known = KNOWN_HEROES.split(",").map((name) => name.trim());
  if (!hero) {
    const lower = text.toLowerCase();
    const found = known.find((name) => lower.includes(name.toLowerCase()));
    if (found) hero = found;
  }
  if (!hero) {
    const found = known.find((name) => new RegExp(`\\b${escapeRegExp(name)}\\b`, "i").test(text));
    if (found) hero = found;
  }
  return { hero, enemies: dedupeNames(enemies) };
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function parseJsonLoose(raw: string): unknown {
  let text = raw.trim().replace(/^\uFEFF/, "");
  if (!text) throw new GuideParseError("The model returned an empty response.");

  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(text);
  if (fenced) text = fenced[1].trim();

  try {
    return JSON.parse(text);
  } catch {
    // Try to isolate the outer JSON object/array.
  }

  const firstBrace = text.indexOf("{");
  const lastBrace = text.lastIndexOf("}");
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    const candidate = text.slice(firstBrace, lastBrace + 1);
    try {
      return JSON.parse(candidate);
    } catch {
      // Fall through to a clearer error.
    }
  }
  const firstBracket = text.indexOf("[");
  const lastBracket = text.lastIndexOf("]");
  if (firstBracket !== -1 && lastBracket > firstBracket) {
    try {
      return JSON.parse(text.slice(firstBracket, lastBracket + 1));
    } catch {
      // Fall through.
    }
  }
  throw new GuideParseError("The model did not return valid JSON.");
}

export function extractionTurns(text: string, images: string[]): ChatTurn[] {
  const system = `You extract Deadlock hero names from a player's message and screenshots.

Deadlock is a 6v6 hero shooter / MOBA. Known heroes include: ${KNOWN_HEROES}. Newer heroes may also exist, so accept any plausible hero name you can read.

Return ONLY a JSON object with this shape:
{"hero": string | null, "enemies": string[]}

Rules:
- "hero" is the character the user says they are playing (their own hero). If multiple screenshots show teams, identify the user's own hero from their wording or the highlighted/player-controlled slot.
- "enemies" are the opposing team's heroes, up to 6. Do not include the user's own hero in "enemies".
- Normalize hero names to their standard Deadlock capitalization (e.g. "lady geist" -> "Lady Geist").
- Do not invent heroes. If the hero is not mentioned or visible, use null. If enemies are not mentioned or visible, use [].
- Deduplicate enemies.
- Return JSON only, with no markdown fences or commentary.`;

  const userText = text.trim()
    ? `Player message:\n${text.trim()}`
    : "Identify the user's hero and enemy heroes from the attached screenshot(s).";

  return [
    { role: "system", text: system },
    { role: "user", text: userText, images },
  ];
}

export function parseHeroExtraction(raw: string): HeroExtraction {
  let data: unknown;
  try {
    data = parseJsonLoose(raw);
  } catch {
    throw new GuideParseError("Could not read hero names from the model response.");
  }
  if (!data || typeof data !== "object") {
    throw new GuideParseError("Could not read hero names from the model response.");
  }
  const obj = data as Record<string, unknown>;
  const rawHero =
    obj.hero ?? obj.yourHero ?? obj.ownHero ?? obj.character ?? obj.playerHero ?? obj.player;
  const hero = cleanName(rawHero) || null;

  const enemySource =
    obj.enemies ?? obj.enemyTeam ?? obj.enemy_team ?? obj.opponents ?? obj.opponentTeam;
  let enemyValues: unknown[] = [];
  if (Array.isArray(enemySource)) enemyValues = enemySource;
  else if (typeof enemySource === "string") {
    enemyValues = enemySource.split(/[,;\n]|\band\b/gi);
  }
  const enemies = dedupeNames(
    enemyValues
      .map((value) => {
        if (typeof value === "string") return value;
        if (value && typeof value === "object") {
          const entry = value as Record<string, unknown>;
          return String(entry.name ?? entry.hero ?? "");
        }
        return "";
      })
      .filter(Boolean),
  ).filter((enemy) => !hero || enemy.toLowerCase() !== hero.toLowerCase());

  return { hero, enemies };
}

export async function extractHeroesFromInput(
  text: string,
  images: string[],
  llm: LLMSettings,
  signal?: AbortSignal,
): Promise<HeroExtraction> {
  const raw = await callLLM(llm, extractionTurns(text, images), {
    json: true,
    maxTokens: 300,
    signal,
  });
  const fallback = heuristicNamesFromText(text);
  try {
    const parsed = parseHeroExtraction(raw);
    if (parsed.hero) return parsed;
    if (fallback.hero) {
      return {
        hero: fallback.hero,
        enemies: dedupeNames([...parsed.enemies, ...fallback.enemies]).filter(
          (enemy) => enemy.toLowerCase() !== fallback.hero?.toLowerCase(),
        ),
      };
    }
    return parsed;
  } catch (error) {
    if (fallback.hero) return fallback;
    throw error;
  }
}

export function buildSearchQueries(hero: string, enemies: string[]): string[] {
  const ownHero = cleanName(hero);
  const enemyList = dedupeNames(enemies).filter(
    (enemy) => enemy.toLowerCase() !== ownHero.toLowerCase(),
  );
  const queries = [
    `Deadlock ${ownHero} best builds items buy order early game mid game late game tracklock.gg deadlock.gg`,
    `Deadlock ${ownHero} pro build guide ability order items 2026 tracklock.gg deadlocklabs.gg`,
  ];
  for (const enemy of enemyList.slice(0, 6)) {
    queries.push(`Deadlock counter ${enemy} best items to buy counter pick tracklock.gg`);
  }
  return queries;
}

export function formatSearchResultsForPrompt(results: SearchResult[], maxChars = 30000): string {
  let remaining = maxChars;
  const blocks: string[] = [];
  for (let index = 0; index < results.length; index += 1) {
    const result = results[index];
    if (remaining <= 300) break;
    const header = `[${index + 1}] ${result.title}\nURL: ${result.url || "(no url)"}\n`;
    const budget = Math.max(200, Math.min(2200, remaining - header.length - 20));
    const content =
      result.content.length > budget ? `${result.content.slice(0, budget)}…` : result.content;
    const block = `${header}${content}\n`;
    blocks.push(block);
    remaining -= block.length;
  }
  return blocks.join("\n---\n");
}

function analysisSystemPrompt(): string {
  return `You are Deadlock Helper, an expert Deadlock coach. You are given web search results gathered from Deadlock build sites such as tracklock.gg, deadlock.gg, deadlocklabs.gg, mobalytics.gg, and community guides.

Current date: ${new Date().toISOString().slice(0, 10)}. Prefer the newest patch/build information found in the search results.

Return ONLY one valid JSON object (no markdown fences, no commentary) with EXACTLY this shape:
{
  "hero": string,
  "patch": string | undefined,
  "summary": string,
  "builds": [
    {
      "rank": number,
      "name": string,
      "style": string,
      "summary": string,
      "confidence": "high" | "medium" | "low",
      "source": { "title": string, "url": string },
      "earlyGame": { "overview": string, "items": [{ "order": number, "name": string, "why": string }] },
      "midGame": { "overview": string, "items": [{ "order": number, "name": string, "why": string }] },
      "lateGame": { "overview": string, "items": [{ "order": number, "name": string, "why": string }] }
    }
  ],
  "counters": [
    {
      "enemy": string,
      "summary": string,
      "items": [{ "name": string, "timing": "early" | "mid" | "late", "why": string }],
      "tips": [string]
    }
  ],
  "sources": [{ "title": string, "url": string }],
  "notes": string
}

Rules:
1. Provide 3 DISTINCT popular builds for the player's hero, ordered from most popular/strongest to least. Each build is "Build 1", "Build 2", "Build 3" in the UI.
2. EVERY build MUST contain earlyGame, midGame, and lateGame. Every phase MUST contain at least one item. Keep the exact item names and the EXACT purchase order stated by the source build. Never alphabetize or reorder items. "order" starts at 1 within each phase and follows the source's buy order. Preserve item order across early -> mid -> late as the build states it.
3. Use search-result page content as the source of truth for the current meta. Do not invent URLs. Only cite URLs that appear in the provided search results. If a source has a build name/author/site, include it in "name" or "source.title".
4. If search results are missing a detail, you may fill minor gaps using well-known Deadlock item knowledge, but lower "confidence" and explain the gap in "notes". Never fabricate a link.
5. Provide one counter entry for EVERY enemy hero in the enemy list, using their exact names. Counters must include item recommendations with timing (early/mid/late) and actionable gameplay tips. If the player also counters that enemy with their own kit, include it in tips.
6. Keep item names concise and use the official Deadlock item names. Keep "why" short and practical.
7. "sources" must contain the cited search result URLs (title + url) that support the builds/counters.
8. Output valid JSON only. No trailing commas. Include no text before or after the JSON object.`;
}

export function buildAnalysisTurns(
  hero: string,
  enemies: string[],
  results: SearchResult[],
): ChatTurn[] {
  const formatted = formatSearchResultsForPrompt(results);
  return [
    { role: "system", text: analysisSystemPrompt() },
    {
      role: "user",
      text: `Player's hero: ${hero}
Enemy team: ${enemies.length ? enemies.join(", ") : "(none provided)"}

Web search results:
${formatted || "(No search results were returned.)"}

Produce the JSON guide now.`,
    },
  ];
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function asText(value: unknown): string {
  if (typeof value === "string") return value.trim();
  if (typeof value === "number") return String(value);
  return "";
}

function normalizeSource(
  value: unknown,
  allowed: Map<string, SourceLink>,
): { title?: string; url?: string } | undefined {
  if (typeof value === "string") {
    const url = allowed.get(normalizeUrl(value));
    return url ? { title: url.title, url: url.url } : undefined;
  }
  const obj = asRecord(value);
  if (!obj) return undefined;
  const rawUrl = asText(obj.url) || asText(obj.link);
  const match = rawUrl ? allowed.get(normalizeUrl(rawUrl)) : undefined;
  if (match) {
    const title = asText(obj.title) || match.title;
    return { title: title || undefined, url: match.url };
  }
  const title = asText(obj.title) || asText(obj.name);
  return title ? { title } : undefined;
}

function normalizeUrl(url: string): string {
  return url.trim().replace(/#.*$/, "").replace(/\/+$/, "").toLowerCase();
}

function normalizeItems(value: unknown): BuildItem[] {
  const arr = Array.isArray(value)
    ? value
    : Array.isArray(asRecord(value)?.items)
      ? (asRecord(value)?.items as unknown[])
      : [];
  const items: BuildItem[] = [];
  for (const entry of arr) {
    if (typeof entry === "string") {
      const name = asText(entry);
      if (name) items.push({ order: items.length + 1, name, why: "" });
      continue;
    }
    const obj = asRecord(entry);
    if (!obj) continue;
    const name =
      asText(obj.name) ||
      asText(obj.item) ||
      asText(obj.title) ||
      asText(obj.itemName) ||
      asText(obj.item_name);
    if (!name) continue;
    const why =
      asText(obj.why) ||
      asText(obj.reason) ||
      asText(obj.description) ||
      asText(obj.notes) ||
      asText(obj.note);
    items.push({
      order: items.length + 1,
      name: cleanName(name) || name,
      ...(why ? { why } : {}),
    });
  }
  return items;
}

function normalizePhase(value: unknown): BuildPhase {
  if (Array.isArray(value)) {
    return { items: normalizeItems(value) };
  }
  const obj = asRecord(value);
  if (!obj) return { items: [] };
  const overview =
    asText(obj.overview) || asText(obj.summary) || asText(obj.notes) || asText(obj.description);
  const arrayCandidates = [
    obj.items,
    obj.itemOrder,
    obj.item_order,
    obj.buildOrder,
    obj.build_order,
    obj.purchases,
    obj.list,
    obj.order,
  ];
  const itemsSource = arrayCandidates.find((candidate) => Array.isArray(candidate));
  const items = itemsSource
    ? normalizeItems(itemsSource)
    : normalizeItems(
        // Some models return {items: {...}} or a single item object.
        Object.keys(obj).some((key) => /name|item|title/i.test(key)) ? [obj] : [],
      );
  return {
    ...(overview ? { overview } : {}),
    items,
  };
}

function normalizeConfidence(value: unknown): GuideBuild["confidence"] {
  const text = asText(value).toLowerCase();
  if (text === "high" || text === "medium" || text === "low") return text;
  return "medium";
}

function normalizeBuild(
  raw: unknown,
  index: number,
  allowed: Map<string, SourceLink>,
): GuideBuild {
  const obj = asRecord(raw) ?? {};
  const phaseAliases = {
    earlyGame: ["earlyGame", "early_game", "early"],
    midGame: ["midGame", "mid_game", "mid"],
    lateGame: ["lateGame", "late_game", "late", "endGame", "end_game", "end"],
  } as const;
  const pickPhase = (aliases: readonly string[]) => {
    for (const key of aliases) {
      if (obj[key] !== undefined) return normalizePhase(obj[key]);
    }
    return { items: [] };
  };

  const build: GuideBuild = {
    rank: index + 1,
    name: asText(obj.name) || asText(obj.title) || `Build ${index + 1}`,
    style: asText(obj.style) || asText(obj.archetype) || undefined,
    summary: asText(obj.summary) || asText(obj.description) || undefined,
    confidence: normalizeConfidence(obj.confidence),
    earlyGame: pickPhase(phaseAliases.earlyGame),
    midGame: pickPhase(phaseAliases.midGame),
    lateGame: pickPhase(phaseAliases.lateGame),
  };
  const source = normalizeSource(obj.source, allowed);
  if (source) build.source = source;
  else if (asText(obj.source)) build.source = { title: asText(obj.source) };

  const missingPhases = [
    build.earlyGame.items.length ? "" : "early game",
    build.midGame.items.length ? "" : "mid game",
    build.lateGame.items.length ? "" : "late game",
  ].filter(Boolean);
  if (missingPhases.length) {
    throw new GuideParseError(
      `Build ${index + 1} is missing ordered items for: ${missingPhases.join(", ")}.`,
    );
  }
  return build;
}

function normalizeCounter(raw: unknown): EnemyCounter | null {
  const obj = asRecord(raw);
  if (!obj) return null;
  const enemy = cleanName(obj.enemy ?? obj.hero ?? obj.name ?? obj.opponent);
  if (!enemy) return null;
  const itemSource = Array.isArray(obj.items)
    ? obj.items
    : Array.isArray(obj.counterItems)
      ? obj.counterItems
      : Array.isArray(obj.counter_items)
        ? obj.counter_items
        : [];
  const items = itemSource
    .map((entry): CounterItem | null => {
      if (typeof entry === "string") {
        const name = cleanName(entry);
        return name ? { name, why: "" } : null;
      }
      const item = asRecord(entry);
      if (!item) return null;
      const name = cleanName(item.name ?? item.item ?? item.title);
      if (!name) return null;
      return {
        name,
        timing: asText(item.timing) || asText(item.phase) || asText(item.when) || undefined,
        why: asText(item.why) || asText(item.reason) || asText(item.description) || undefined,
      };
    })
    .filter((item): item is CounterItem => item !== null);
  const rawTips = obj.tips ?? obj.playstyleTips ?? obj.playstyle_tips ?? obj.advice;
  const tips = (Array.isArray(rawTips) ? rawTips : typeof rawTips === "string" ? [rawTips] : [])
    .map((tip) => asText(tip))
    .filter(Boolean);
  return {
    enemy,
    summary: asText(obj.summary) || asText(obj.threat) || undefined,
    items,
    tips,
  };
}

function normalizeGuide(
  raw: unknown,
  expectedHero: string,
  expectedEnemies: string[],
  results: SearchResult[],
): BuildGuide {
  const data = asRecord(raw);
  if (!data) throw new GuideParseError("The model response was not a JSON object.");

  const allowed = new Map<string, SourceLink>();
  for (const result of results) {
    if (!result.url) continue;
    const key = normalizeUrl(result.url);
    if (!allowed.has(key)) allowed.set(key, { title: result.title, url: result.url });
  }

  const rawBuilds = data.builds;
  if (!Array.isArray(rawBuilds)) {
    throw new GuideParseError("The model response did not include a builds array.");
  }
  const builds = rawBuilds
    .map((build, index) => normalizeBuild(build, index, allowed))
    .filter(Boolean);
  if (builds.length < 3) {
    throw new GuideParseError(
      `The model returned ${builds.length} build${builds.length === 1 ? "" : "s"} instead of at least 3.`,
    );
  }

  const rawCounters = [
    ...(Array.isArray(data.counters) ? data.counters : []),
    ...(Array.isArray(data.counter) ? data.counter : []),
  ];
  const parsedCounters = rawCounters
    .map(normalizeCounter)
    .filter((counter): counter is EnemyCounter => Boolean(counter));

  const counters: EnemyCounter[] = [];
  const usedCounters = new Set<number>();
  for (const enemy of expectedEnemies) {
    const matchIndex = parsedCounters.findIndex(
      (counter, index) =>
        !usedCounters.has(index) && counter.enemy.toLowerCase() === enemy.toLowerCase(),
    );
    if (matchIndex !== -1) {
      usedCounters.add(matchIndex);
      const counter = parsedCounters[matchIndex];
      counters.push({ ...counter, enemy });
    } else {
      counters.push({
        enemy,
        summary:
          "No specific counter details were found in the search results for this enemy. Treat this as a manual scouting note.",
        items: [],
        tips: [],
      });
    }
  }
  // Preserve extra counters the model found for other relevant enemies.
  parsedCounters.forEach((counter, index) => {
    if (!usedCounters.has(index)) counters.push(counter);
  });

  const rawSources = Array.isArray(data.sources) ? data.sources : [];
  const sources: SourceLink[] = [];
  const seenSources = new Set<string>();
  for (const entry of rawSources) {
    const source = normalizeSource(entry, allowed);
    if (!source?.url) continue;
    const key = normalizeUrl(source.url);
    if (seenSources.has(key)) continue;
    seenSources.add(key);
    sources.push({ title: source.title, url: source.url });
  }
  if (!sources.length) {
    for (const result of results) {
      if (!result.url) continue;
      const key = normalizeUrl(result.url);
      if (seenSources.has(key)) continue;
      seenSources.add(key);
      sources.push({ title: result.title, url: result.url });
      if (sources.length >= 8) break;
    }
  }

  return {
    hero: cleanName(data.hero) || expectedHero,
    patch: asText(data.patch) || undefined,
    summary: asText(data.summary) || undefined,
    builds,
    counters,
    sources,
    notes: asText(data.notes) || undefined,
  };
}

export async function generateGuide(
  hero: string,
  enemies: string[],
  results: SearchResult[],
  llm: LLMSettings,
  signal?: AbortSignal,
): Promise<BuildGuide> {
  const turns = buildAnalysisTurns(hero, enemies, results);
  let lastError: unknown;
  let lastRaw = "";

  for (let attempt = 0; attempt < 2; attempt += 1) {
    const currentTurns =
      attempt === 0
        ? turns
        : [
            ...turns,
            {
              role: "assistant" as const,
              text: lastRaw.slice(0, 12000),
            },
            {
              role: "user" as const,
              text: `That response was invalid: ${
                lastError instanceof Error ? lastError.message : String(lastError)
              }. Return the complete corrected JSON object only. Every build must have earlyGame, midGame, and lateGame with at least one item, and there must be at least 3 builds.`,
            },
          ];
    const raw = await callLLM(llm, currentTurns, {
      json: true,
      maxTokens: 8000,
      signal,
    });
    lastRaw = raw;
    try {
      return normalizeGuide(parseJsonLoose(raw), hero, enemies, results);
    } catch (error) {
      lastError = error;
      if (!(error instanceof GuideParseError)) throw error;
    }
  }

  throw new GuideParseError(
    lastError instanceof Error
      ? lastError.message
      : "The model did not return a usable build guide.",
  );
}
