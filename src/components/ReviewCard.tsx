"use client";

import { useState } from "react";
import { ArrowRightIcon, CrosshairIcon } from "./Icons";

export interface ReviewData {
  hero: string;
  enemiesText: string;
  notice?: string;
}

interface ReviewCardProps {
  review: ReviewData;
  onChange: (next: ReviewData) => void;
  onCancel: () => void;
  onConfirm: (hero: string, enemies: string[]) => void;
}

export function splitEnemyNames(value: string): string[] {
  const seen = new Set<string>();
  const names: string[] = [];
  for (const part of value.split(/[,;\n]|\band\b/i)) {
    const name = part
      .replace(/^[\s\-*•\d.]+/, "")
      .replace(/^[\s"'`]+|[\s"'`.,;]+$/g, "")
      .replace(/\s+/g, " ")
      .trim();
    if (!name) continue;
    const key = name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    names.push(name);
  }
  return names;
}

const inputClass =
  "w-full rounded-xl border border-white/10 bg-black/35 px-3 py-2.5 text-sm text-zinc-100 outline-none transition placeholder:text-zinc-600 focus:border-amber-400/50 focus:ring-2 focus:ring-amber-400/10";

export function ReviewCard({ review, onChange, onCancel, onConfirm }: ReviewCardProps) {
  const [error, setError] = useState("");
  const enemies = splitEnemyNames(review.enemiesText);

  const submit = () => {
    const hero = review.hero.trim();
    if (!hero) {
      setError("Enter the hero you are playing before continuing.");
      return;
    }
    setError("");
    onConfirm(hero, splitEnemyNames(review.enemiesText));
  };

  return (
    <section className="rounded-3xl border border-amber-400/25 bg-gradient-to-br from-amber-400/[0.08] to-zinc-900/70 p-4 sm:p-5">
      <div className="flex items-start gap-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-amber-400/25 bg-amber-400/10 text-amber-300">
          <CrosshairIcon className="h-4 w-4" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-[10px] font-semibold uppercase tracking-[0.18em] text-amber-300/80">
            Screenshot read
          </div>
          <h3 className="text-base font-semibold text-zinc-50">Confirm the lineup</h3>
          {review.notice && (
            <p className="mt-1 text-xs leading-relaxed text-amber-200/75">{review.notice}</p>
          )}
          <p className="mt-1 text-xs leading-relaxed text-zinc-500">
            Fix any names before I research builds and counters. Separate enemy heroes with commas.
          </p>

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <div>
              <label
                className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.14em] text-zinc-400"
                htmlFor="review-hero"
              >
                Your hero
              </label>
              <input
                id="review-hero"
                type="text"
                value={review.hero}
                onChange={(event) => {
                  setError("");
                  onChange({ ...review, hero: event.target.value });
                }}
                placeholder="e.g. Haze"
                autoFocus
                autoComplete="off"
                className={inputClass}
              />
            </div>
            <div>
              <label
                className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.14em] text-zinc-400"
                htmlFor="review-enemies"
              >
                Enemy team
              </label>
              <input
                id="review-enemies"
                type="text"
                value={review.enemiesText}
                onChange={(event) => onChange({ ...review, enemiesText: event.target.value })}
                placeholder="e.g. Seven, Wraith, Bebop"
                autoComplete="off"
                className={inputClass}
              />
            </div>
          </div>

          {enemies.length > 0 && (
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {enemies.map((enemy) => (
                <span
                  key={enemy}
                  className="rounded-full border border-white/10 bg-white/5 px-2 py-0.5 text-[10px] text-zinc-300"
                >
                  vs {enemy}
                </span>
              ))}
            </div>
          )}

          {error && <p className="mt-2 text-xs text-rose-300">{error}</p>}

          <div className="mt-4 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={submit}
              className="inline-flex items-center gap-2 rounded-xl bg-amber-400 px-3.5 py-2 text-xs font-semibold text-zinc-950 transition hover:bg-amber-300"
            >
              Find builds & counters
              <ArrowRightIcon className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={onCancel}
              className="rounded-xl border border-white/10 px-3.5 py-2 text-xs font-medium text-zinc-400 transition hover:border-white/20 hover:text-zinc-200"
            >
              Cancel
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
