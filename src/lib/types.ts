export type LLMProviderId =
  | "openrouter"
  | "openai"
  | "anthropic"
  | "google"
  | "groq"
  | "mistral"
  | "ollama"
  | "custom";

export type SearchProviderId = "mcp" | "tavily" | "exa" | "brave" | "serper";

export interface LLMSettings {
  provider: LLMProviderId;
  apiKey: string;
  baseUrl: string;
  model: string;
}

export interface SearchSettings {
  provider: SearchProviderId;
  apiKey: string;
  mcpUrl: string;
  mcpToken: string;
  mcpToolName: string;
}

export interface AppSettings {
  llm: LLMSettings;
  search: SearchSettings;
}

export interface ChatTurn {
  role: "system" | "user" | "assistant";
  text: string;
  /** Data URLs (`data:image/...;base64,...`) for multimodal models. */
  images?: string[];
}

export interface HeroExtraction {
  hero: string | null;
  enemies: string[];
}

export interface BuildItem {
  order: number;
  name: string;
  why?: string;
}

export interface BuildPhase {
  overview?: string;
  items: BuildItem[];
}

export interface GuideBuild {
  rank: number;
  name: string;
  style?: string;
  summary?: string;
  confidence?: "high" | "medium" | "low";
  source?: {
    title?: string;
    url?: string;
  };
  earlyGame: BuildPhase;
  midGame: BuildPhase;
  lateGame: BuildPhase;
}

export interface CounterItem {
  name: string;
  timing?: string;
  why?: string;
}

export interface EnemyCounter {
  enemy: string;
  summary?: string;
  items: CounterItem[];
  tips: string[];
}

export interface SourceLink {
  title?: string;
  url: string;
}

export interface BuildGuide {
  hero: string;
  patch?: string;
  summary?: string;
  builds: GuideBuild[];
  counters: EnemyCounter[];
  sources: SourceLink[];
  notes?: string;
}

export interface SearchResult {
  title: string;
  url: string;
  content: string;
}

export type ChatMessage =
  | {
      id: string;
      role: "user";
      text: string;
      images?: string[];
    }
  | {
      id: string;
      role: "assistant";
      kind: "guide";
      guide: BuildGuide;
    }
  | {
      id: string;
      role: "assistant";
      kind: "error";
      text: string;
    }
  | {
      id: string;
      role: "assistant";
      kind: "note";
      text: string;
    };
