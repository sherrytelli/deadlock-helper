import type {
  BuildGuide,
  BuildPhase,
  EnemyCounter,
  GuideBuild,
} from "@/lib/types";
import { ExternalLinkIcon, ShieldIcon, SparkIcon } from "./Icons";

const PHASE_META = [
  {
    key: "earlyGame",
    label: "Early Game",
    dot: "bg-emerald-400",
    text: "text-emerald-300",
    border: "border-emerald-400/15",
    bg: "bg-emerald-400/[0.04]",
  },
  {
    key: "midGame",
    label: "Mid Game",
    dot: "bg-amber-400",
    text: "text-amber-300",
    border: "border-amber-400/15",
    bg: "bg-amber-400/[0.04]",
  },
  {
    key: "lateGame",
    label: "End Game",
    dot: "bg-rose-400",
    text: "text-rose-300",
    border: "border-rose-400/15",
    bg: "bg-rose-400/[0.04]",
  },
] as const;

const CONFIDENCE_STYLES: Record<string, string> = {
  high: "border-emerald-400/25 bg-emerald-400/10 text-emerald-300",
  medium: "border-amber-400/25 bg-amber-400/10 text-amber-300",
  low: "border-rose-400/25 bg-rose-400/10 text-rose-300",
};

function SectionHeading({
  step,
  title,
  subtitle,
}: {
  step: string;
  title: string;
  subtitle: string;
}) {
  return (
    <div className="mb-4 flex items-end justify-between gap-4">
      <div className="flex items-center gap-3">
        <span className="font-mono text-[11px] tracking-[0.2em] text-amber-400/80">
          {step}
        </span>
        <div>
          <h3 className="text-lg font-semibold tracking-tight text-zinc-100">{title}</h3>
          <p className="text-xs text-zinc-500">{subtitle}</p>
        </div>
      </div>
    </div>
  );
}

function PhaseBlock({
  phase,
  meta,
}: {
  phase: BuildPhase;
  meta: (typeof PHASE_META)[number];
}) {
  return (
    <div className={`rounded-xl border ${meta.border} ${meta.bg} p-3`}>
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className={`h-1.5 w-1.5 rounded-full ${meta.dot}`} />
          <span
            className={`text-[10px] font-semibold uppercase tracking-[0.16em] ${meta.text}`}
          >
            {meta.label}
          </span>
        </div>
        <span className="font-mono text-[10px] text-zinc-600">
          {phase.items.length} {phase.items.length === 1 ? "item" : "items"}
        </span>
      </div>
      {phase.overview && (
        <p className="mb-2 text-[11px] leading-relaxed text-zinc-500">{phase.overview}</p>
      )}
      <ol className="space-y-2">
        {phase.items.map((item) => (
          <li key={`${item.order}-${item.name}`} className="flex gap-2.5">
            <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-white/10 bg-black/30 font-mono text-[10px] text-zinc-400">
              {item.order}
            </span>
            <div className="min-w-0">
              <div className="break-words text-[13px] font-medium leading-snug text-zinc-100">
                {item.name}
              </div>
              {item.why && (
                <p className="mt-0.5 text-[11px] leading-relaxed text-zinc-500">{item.why}</p>
              )}
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}

function BuildCard({ build }: { build: GuideBuild }) {
  const confidence = build.confidence ?? "medium";
  return (
    <article className="relative flex flex-col rounded-2xl border border-white/10 bg-gradient-to-b from-zinc-900/90 to-zinc-950/95 p-4 shadow-[0_20px_50px_-30px_rgba(0,0,0,0.9)]">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/25 bg-amber-400/10 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-amber-300">
          <SparkIcon className="h-3 w-3" />
          Build {build.rank}
        </span>
        <span
          className={`rounded-full border px-2 py-0.5 text-[9px] font-medium uppercase tracking-wider ${
            CONFIDENCE_STYLES[confidence] ?? CONFIDENCE_STYLES.medium
          }`}
          title="How complete and consistent the source data was"
        >
          {confidence} confidence
        </span>
      </div>

      <div className="mt-3">
        <h4 className="text-base font-semibold leading-snug text-zinc-50">{build.name}</h4>
        {build.style && (
          <div className="mt-1.5 inline-flex rounded-md border border-teal-400/20 bg-teal-400/[0.07] px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider text-teal-300">
            {build.style}
          </div>
        )}
        {build.summary && (
          <p className="mt-2 text-xs leading-relaxed text-zinc-400">{build.summary}</p>
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-[10px] text-zinc-500">
        {build.source?.title && <span className="truncate">Source: {build.source.title}</span>}
        {build.source?.url && (
          <a
            href={build.source.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-amber-400/90 transition hover:text-amber-300"
          >
            open <ExternalLinkIcon className="h-3 w-3" />
          </a>
        )}
      </div>

      <div className="mt-4 flex flex-1 flex-col gap-2.5">
        {PHASE_META.map((meta) => (
          <PhaseBlock key={meta.key} phase={build[meta.key]} meta={meta} />
        ))}
      </div>
    </article>
  );
}

const TIMING_STYLES: Record<string, string> = {
  early: "border-emerald-400/25 bg-emerald-400/10 text-emerald-300",
  mid: "border-amber-400/25 bg-amber-400/10 text-amber-300",
  late: "border-rose-400/25 bg-rose-400/10 text-rose-300",
};

function timingClass(timing?: string): string {
  const value = timing?.toLowerCase() ?? "";
  if (value.includes("early")) return TIMING_STYLES.early;
  if (value.includes("mid")) return TIMING_STYLES.mid;
  if (value.includes("late") || value.includes("end")) return TIMING_STYLES.late;
  return "border-white/10 bg-white/5 text-zinc-400";
}

function CounterCard({ counter }: { counter: EnemyCounter }) {
  return (
    <article className="rounded-2xl border border-white/10 bg-zinc-900/55 p-4">
      <div className="flex items-start gap-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-rose-400/20 bg-rose-400/10 text-rose-300">
          <ShieldIcon className="h-4 w-4" />
        </div>
        <div className="min-w-0">
          <div className="text-[10px] font-semibold uppercase tracking-[0.18em] text-rose-300/80">
            Counter
          </div>
          <h4 className="text-base font-semibold text-zinc-50">{counter.enemy}</h4>
        </div>
      </div>

      {counter.summary && (
        <p className="mt-2.5 text-xs leading-relaxed text-zinc-400">{counter.summary}</p>
      )}

      {counter.items.length > 0 && (
        <div className="mt-3">
          <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-zinc-500">
            Items to buy
          </div>
          <ul className="space-y-1.5">
            {counter.items.map((item) => (
              <li key={`${item.name}-${item.timing ?? ""}`} className="flex flex-wrap items-center gap-1.5">
                <span className="text-[13px] font-medium text-zinc-100">{item.name}</span>
                {item.timing && (
                  <span
                    className={`rounded border px-1.5 py-0.5 text-[9px] font-medium uppercase tracking-wider ${timingClass(
                      item.timing,
                    )}`}
                  >
                    {item.timing}
                  </span>
                )}
                {item.why && <span className="w-full text-[11px] text-zinc-500">{item.why}</span>}
              </li>
            ))}
          </ul>
        </div>
      )}

      {counter.tips.length > 0 && (
        <div className="mt-3">
          <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-zinc-500">
            How to play it
          </div>
          <ul className="space-y-1.5">
            {counter.tips.map((tip, index) => (
              <li key={`${index}-${tip}`} className="flex gap-2 text-[11px] leading-relaxed text-zinc-400">
                <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-amber-400/70" />
                <span>{tip}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </article>
  );
}

export function GuideView({ guide }: { guide: BuildGuide }) {
  const visibleBuilds = guide.builds.slice(0, 3);
  return (
    <div className="space-y-7">
      <header>
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full border border-amber-400/25 bg-amber-400/10 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.18em] text-amber-300">
            Matchup guide
          </span>
          {guide.patch && (
            <span className="rounded-full border border-white/10 bg-white/5 px-2.5 py-0.5 text-[10px] text-zinc-400">
              {guide.patch}
            </span>
          )}
        </div>
        <h2 className="mt-2 text-2xl font-semibold tracking-tight text-zinc-50">
          {guide.hero}
        </h2>
        {guide.summary && (
          <p className="mt-1.5 max-w-3xl text-sm leading-relaxed text-zinc-400">{guide.summary}</p>
        )}
      </header>

      <section>
        <SectionHeading
          step="01"
          title="Top builds"
          subtitle="Buy items in the exact order shown inside each phase."
        />
        <div className="grid gap-4 lg:grid-cols-3">
          {visibleBuilds.map((build) => (
            <BuildCard key={`${build.rank}-${build.name}`} build={build} />
          ))}
        </div>
      </section>

      {guide.counters.length > 0 && (
        <section>
          <SectionHeading
            step="02"
            title="Enemy counters"
            subtitle="Items and tactics to shut down each enemy hero."
          />
          <div className="grid gap-3 md:grid-cols-2">
            {guide.counters.map((counter) => (
              <CounterCard key={counter.enemy} counter={counter} />
            ))}
          </div>
        </section>
      )}

      {guide.notes && (
        <div className="rounded-2xl border border-amber-400/15 bg-amber-400/[0.04] p-4">
          <div className="mb-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-amber-300/80">
            Notes from the research
          </div>
          <p className="text-xs leading-relaxed text-zinc-400">{guide.notes}</p>
        </div>
      )}

      {guide.sources.length > 0 && (
        <details className="group rounded-2xl border border-white/10 bg-zinc-900/40">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-xs font-medium text-zinc-300">
            <span>Sources used ({guide.sources.length})</span>
            <span className="text-[10px] text-zinc-500 transition group-open:rotate-180">▼</span>
          </summary>
          <ul className="space-y-2 border-t border-white/5 px-4 py-3">
            {guide.sources.map((source) => (
              <li key={source.url} className="text-xs">
                <a
                  href={source.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-start gap-1.5 break-all text-zinc-400 transition hover:text-amber-300"
                >
                  <ExternalLinkIcon className="mt-0.5 h-3 w-3 shrink-0" />
                  <span>{source.title || source.url}</span>
                </a>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
