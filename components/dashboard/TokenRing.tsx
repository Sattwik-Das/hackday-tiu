"use client";

import { useState } from "react";

// A small progress ring for AI token usage: how much of today's budget Vardaan has spent on your
// calls and tasks. Hover or focus shows the numbers. Blue while there's room, amber past 70%,
// red past 90%.

export type Usage = { today: number; total: number; budget: number };

/** 12,345 -> "12.3k", 1,234,567 -> "1.2M". */
export function compact(n: number) {
  if (n < 1000) return String(n);
  if (n < 1_000_000) return `${(n / 1000).toFixed(n < 10_000 ? 1 : 0).replace(/\.0$/, "")}k`;
  return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
}

function tone(pct: number) {
  return pct >= 0.9 ? "#ff7a6b" : pct >= 0.7 ? "#f6c87a" : "#8ccbff";
}

/** The ring alone. `value` of `max` fills it. */
export function Ring({ value, max, size = 20, stroke = 2.5 }: { value: number; max: number; size?: number; stroke?: number }) {
  const pct = Math.min(1, max > 0 ? value / max : 0);
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden className="shrink-0 -rotate-90">
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="currentColor" strokeOpacity={0.14} strokeWidth={stroke} />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke={tone(pct)}
        strokeWidth={stroke}
        strokeLinecap="round"
        strokeDasharray={c}
        strokeDashoffset={c * (1 - Math.max(pct, value > 0 ? 0.03 : 0))}
        className="transition-[stroke-dashoffset] duration-700 ease-out"
      />
    </svg>
  );
}

/** The header ring: today's tokens against the daily budget, with a hover card. */
export default function TokenRing({ usage }: { usage: Usage | null | undefined }) {
  const [open, setOpen] = useState(false);
  if (!usage) return null;
  const pct = Math.min(1, usage.today / usage.budget);
  const label = `${usage.today.toLocaleString("en-IN")} AI tokens used today, ${Math.round(pct * 100)}% of the daily budget`;
  return (
    <div className="relative" onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)}>
      <button
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        aria-label={label}
        className="flex h-9 items-center gap-2 rounded-[10px] border border-white/10 bg-white/[0.03] px-2.5 text-[12px] tabular-nums text-ink/70 transition hover:border-white/20 hover:text-ink"
      >
        <Ring value={usage.today} max={usage.budget} size={18} stroke={2.5} />
        <span className="hidden sm:inline">{compact(usage.today)}</span>
      </button>
      {open && (
        <div role="tooltip" className="absolute right-0 top-full z-40 mt-2 w-[248px] rounded-[14px] border border-white/10 bg-[#1b1a18]/95 p-4 shadow-[0_20px_48px_-16px_rgba(0,0,0,0.9)] backdrop-blur-xl">
          <div className="flex items-center gap-3">
            <Ring value={usage.today} max={usage.budget} size={40} stroke={4} />
            <div>
              <p className="text-[18px] font-medium tabular-nums leading-none text-ink">{usage.today.toLocaleString("en-IN")}</p>
              <p className="mt-1 text-[11.5px] text-ink/50">AI tokens used today</p>
            </div>
          </div>
          <div className="mt-3.5 h-1 overflow-hidden rounded-full bg-white/[0.08]">
            <div className="h-full rounded-full transition-[width] duration-700" style={{ width: `${Math.max(pct * 100, usage.today ? 2 : 0)}%`, background: tone(pct) }} />
          </div>
          <dl className="mt-3 space-y-1.5 text-[12px]">
            <div className="flex justify-between">
              <dt className="text-ink/50">Daily budget</dt>
              <dd className="tabular-nums text-ink/80">
                {compact(usage.budget)} · {Math.round(pct * 100)}%
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-ink/50">All time</dt>
              <dd className="tabular-nums text-ink/80">{usage.total.toLocaleString("en-IN")}</dd>
            </div>
          </dl>
          <p className="mt-3 border-t border-white/[0.07] pt-2.5 text-[11px] leading-[16px] text-ink/40">Counted from every AI reply on your calls and tasks. Resets at midnight.</p>
        </div>
      )}
    </div>
  );
}

/** A mini ring and count for one task or call. Fills against a share of the daily budget. */
export function TokenChip({ tokens }: { tokens?: number; budget?: number }) {
  if (!tokens) return null;
  // A plain pill: a ring here read as a loading spinner.
  return (
    <span
      title={`${tokens.toLocaleString("en-IN")} AI tokens used`}
      className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-white/10 bg-white/[0.04] px-2 py-[2px] text-[11px] tabular-nums text-ink/55"
    >
      <svg viewBox="0 0 16 16" className="h-2.5 w-2.5 text-[#8ccbff]" fill="currentColor" aria-hidden>
        <path d="M8 0c.4 3.9 2.1 5.6 6 6-3.9.4-5.6 2.1-6 6-.4-3.9-2.1-5.6-6-6 3.9-.4 5.6-2.1 6-6Z" transform="translate(0 2)" />
      </svg>
      {compact(tokens)} tokens
    </span>
  );
}
