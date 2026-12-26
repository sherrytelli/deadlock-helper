"use client";

import { ArrowRightIcon, CheckIcon, CrosshairIcon, GlobeIcon, ShieldIcon, SparkIcon } from "./Icons";

interface EmptyStateProps {
  llmReady: boolean;
  searchReady: boolean;
  llmLabel: string;
  modelLabel: string;
  searchLabel: string;
  onOpenSettings: () => void;
  onExample: (text: string) => void;
}

const EXAMPLES = [
  "I'm playing Haze. Enemy team: Seven, Wraith, Bebop, Dynamo, Lash, Vindicta.",
  "I'm playing Abrams against Infernus, Lady Geist, Grey Talon, Kelvin, Paradox, and Yamato.",
  "Pocket vs Calico, Wraith, Haze, Mo & Krill, Vindicta, and Shiv.",
];

const STEPS = [
  {
    step: "01",
    title: "Share the matchup",
    text: "Type your hero and the enemy team, or drop in a screenshot of the scoreboard. Screenshot reads can be edited before we continue.",
    icon: CrosshairIcon,
  },
  {
    step: "02",
    title: "Live web research",
    text: "The app searches tracklock.gg, deadlock.gg, and community build pages through your configured MCP or search provider.",
    icon: GlobeIcon,
  },
  {
    step: "03",
    title: "Ordered builds + counters",
    text: "Get three popular builds with early, mid, and end-game item order, followed by counters for every enemy hero.",
    icon: ShieldIcon,
  },
];

export function EmptyState({
  llmReady,
  searchReady,
  llmLabel,
  modelLabel,
  searchLabel,
  onOpenSettings,
  onExample,
}: EmptyStateProps) {
  const ready = llmReady && searchReady;
  return (
    <div className="mx-auto flex max-w-3xl flex-col items-center py-8 text-center sm:py-12">
      <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.03] px-3 py-1 text-[10px] font-medium uppercase tracking-[0.16em] text-zinc-400">
        <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
        Frontend-only · Your keys stay in this browser
      </div>

      <h2 className="mt-5 text-3xl font-semibold tracking-tight text-zinc-50 sm:text-5xl">
        Know your build.
        <br />
        <span className="bg-gradient-to-r from-amber-300 via-orange-300 to-rose-300 bg-clip-text text-transparent">
          Break their comp.
        </span>
      </h2>
      <p className="mt-4 max-w-xl text-sm leading-relaxed text-zinc-400 sm:text-base">
        Share the hero you are playing and the enemy team by text, screenshot, or both. Get the
        three most popular builds with exact item purchase order, then counters for every enemy
        hero.
      </p>

      {!ready ? (
        <div className="mt-6 w-full max-w-xl rounded-2xl border border-amber-400/25 bg-amber-400/[0.06] p-4 text-left">
          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-amber-400/25 bg-amber-400/10 text-amber-300">
              <SparkIcon className="h-4 w-4" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-sm font-semibold text-zinc-100">
                Finish connecting your tools
              </div>
              <p className="mt-1 text-xs leading-relaxed text-zinc-400">
                {!llmReady && "Add an LLM provider, API key, and model for generating the guide."}
                {!llmReady && !searchReady && " "}
                {!searchReady && "Add a web search MCP server or a direct search API key for live build research."}
              </p>
              <button
                type="button"
                onClick={onOpenSettings}
                className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-3.5 py-2 text-xs font-semibold text-zinc-950 transition hover:bg-amber-300"
              >
                Open settings
                <ArrowRightIcon className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="mt-6 inline-flex flex-wrap items-center justify-center gap-x-2 gap-y-1 rounded-full border border-emerald-400/20 bg-emerald-400/[0.06] px-3.5 py-1.5 text-[11px] text-emerald-200/90">
          <CheckIcon className="h-3.5 w-3.5" />
          <span className="font-medium">{llmLabel}</span>
          <span className="text-emerald-200/50">·</span>
          <span className="max-w-[220px] truncate font-mono text-[10px] text-emerald-200/70">
            {modelLabel}
          </span>
          <span className="text-emerald-200/50">+</span>
          <span className="font-medium">{searchLabel}</span>
        </div>
      )}

      <div className="mt-8 grid w-full gap-3 text-left sm:grid-cols-3">
        {STEPS.map(({ step, title, text, icon: Icon }) => (
          <div
            key={step}
            className="rounded-2xl border border-white/10 bg-zinc-900/40 p-4 transition hover:border-white/15 hover:bg-zinc-900/60"
          >
            <div className="flex items-center justify-between">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-amber-300">
                <Icon className="h-4 w-4" />
              </span>
              <span className="font-mono text-[10px] tracking-[0.18em] text-zinc-600">{step}</span>
            </div>
            <h3 className="mt-3 text-sm font-semibold text-zinc-100">{title}</h3>
            <p className="mt-1.5 text-[11px] leading-relaxed text-zinc-500">{text}</p>
          </div>
        ))}
      </div>

      <div className="mt-7 w-full">
        <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-zinc-600">
          Try an example
        </p>
        <div className="mt-2.5 flex flex-wrap justify-center gap-2">
          {EXAMPLES.map((example, index) => (
            <button
              key={example}
              type="button"
              onClick={() => onExample(example)}
              className="max-w-full rounded-full border border-white/10 bg-white/[0.03] px-3 py-1.5 text-[11px] text-zinc-400 transition hover:border-amber-400/30 hover:bg-amber-400/[0.06] hover:text-zinc-200"
            >
              {index === 0 ? "Haze carry" : index === 1 ? "Abrams tank" : "Pocket vs dive"}
            </button>
          ))}
        </div>
        <p className="mt-2 text-[10px] text-zinc-600">
          Or click the image icon in the composer to attach a screenshot of your match.
        </p>
      </div>
    </div>
  );
}
