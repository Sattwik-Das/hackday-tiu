"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { api } from "@/components/dashboard/api";
import BrandLogo, { type Brand, type Glyph } from "@/components/dashboard/BrandLogo";

// The services Vardaan connects to, with live status from /api/status and how to set each one up.
// Keys live in .env.local on the server; nothing secret is shown here.

export type IntegrationStatus = {
  ai: string | null;
  phone: boolean;
  phoneNumber: string | null;
  publicUrl: boolean;
  email: boolean;
  search?: string;
  google?: { configured: boolean; connected: boolean; email: string | null };
  github?: { connected: boolean; repo: string | null; login: string | null };
};

type State = "connected" | "available" | "soon";
type Group = "Core" | "Apps" | "Developer" | "Knowledge";

type Integration = {
  id: string;
  name: string;
  by?: string;
  body: string;
  group: Group;
  brand?: Brand;
  glyph?: Glyph;
  state: State;
  detail?: string;
  setup?: { steps: string[]; env?: string[] };
  /** One line for the directory. */
  tagline?: string;
  /** Connected from the dashboard itself, not from .env.local. */
  connect?: "github";
};

function build(s: IntegrationStatus | null): Integration[] {
  const search = s?.search ?? "duckduckgo";
  return [
    {
      id: "ai",
      tagline: "Plan, talk and reason on every call and task",
      name: "AI model",
      by: "Groq, Gemini or OpenAI",
      body: "The brain behind every call and task. Free with Groq or Gemini.",
      group: "Core",
      brand: s?.ai === "gemini" ? "gemini" : undefined,
      glyph: "ai",
      state: s?.ai ? "connected" : "available",
      detail: s?.ai ? `Using ${s.ai === "custom" ? "a custom model" : s.ai}` : undefined,
      setup: { steps: ["Create a free key at console.groq.com/keys", "Add it to .env.local and restart the app"], env: ["GROQ_API_KEY"] },
    },
    {
      id: "phone",
      tagline: "Real phone calls in Indian languages and Hinglish",
      name: "Phone calls",
      by: "Sarvam AI",
      body: "Vardaan rings your phone, and answers when you call it, in Indian languages and Hinglish.",
      group: "Core",
      glyph: "phone",
      state: s?.phone ? "connected" : "available",
      detail: s?.phoneNumber ? `Calling from ${s.phoneNumber}` : undefined,
      setup: {
        steps: [
          "Add wallet credit in the Sarvam dashboard, complete KYC and rent a number",
          "Create the Vardaan voice agent with the ask_vardaan tool (docs/SARVAM_SETUP.md)",
          "Run npm run tunnel and npm run dev, then press Call me",
        ],
        env: ["SARVAM_AGENT_API_KEY", "SARVAM_ORG_ID", "SARVAM_WORKSPACE_ID", "SARVAM_APP_ID", "SARVAM_CONNECTION_ID", "SARVAM_PHONE_NUMBER", "PUBLIC_URL"],
      },
    },
    {
      id: "calendar",
      tagline: "Check your schedule and book meetings by voice",
      name: "Google Calendar",
      by: "Google",
      body: "Ask what's on your day, check if you're free, and book meetings. Google emails the invites.",
      group: "Apps",
      brand: "googlecalendar",
      state: s?.google?.connected ? "connected" : "available",
      detail: s?.google?.connected ? `Connected as ${s.google.email}` : undefined,
      setup: {
        steps: ["Create a Google OAuth client (docs/GOOGLE_SETUP.md) and add the keys to .env.local", "Open Settings and press Connect Google"],
        env: ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET"],
      },
    },
    {
      id: "gmail",
      tagline: "Read your inbox aloud and send emergency alerts",
      name: "Gmail",
      by: "Google",
      body: "\"Any unread emails from my professor?\" Vardaan reads your inbox aloud, and sends emergency alerts to your saved contact. It never deletes anything.",
      group: "Apps",
      brand: "gmail",
      state: s?.google?.connected ? "connected" : "available",
      detail: s?.google?.connected ? `Connected as ${s.google.email}` : undefined,
      setup: { steps: ["Comes with the Google Calendar connection: connect Google once in Settings"] },
    },
    {
      id: "email",
      tagline: "Send the emails you approve, from your own address",
      name: "Email sending",
      by: "Gmail SMTP",
      body: "Approved emails are sent for you. Without it, you get a ready-to-send link instead.",
      group: "Apps",
      brand: "gmail",
      state: s?.email ? "connected" : "available",
      detail: s?.email ? "Sending through your mail server" : undefined,
      setup: {
        steps: ["Turn on 2-step verification in your Google account", "Create an app password and add your Gmail settings to .env.local"],
        env: ["SMTP_HOST", "SMTP_USER", "SMTP_PASS"],
      },
    },
    {
      id: "github",
      tagline: "Coding tasks by phone, merged only on your yes",
      name: "GitHub",
      by: "GitHub",
      body: "\"Fix the login bug while I'm out.\" Vardaan hands coding work in your repo to a coding agent, calls you when the pull request is ready, and merges only when you say yes.",
      group: "Developer",
      brand: "github",
      state: s?.github?.connected ? "connected" : "available",
      detail: s?.github?.connected ? `${s.github.repo} · as ${s.github.login}` : undefined,
      connect: "github",
      setup: {
        steps: [
          "Install the Claude Code GitHub Action in your repository (docs/GITHUB_SETUP.md): run /install-github-app in Claude Code, or add the workflow file and an ANTHROPIC_API_KEY secret",
          "Create a fine-grained token for that repository with Contents, Issues and Pull requests set to Read and write, and Actions set to Read",
          "Paste the repository and the token below",
        ],
      },
    },
    {
      id: "whatsapp",
      tagline: "Updates, approvals and photos of bills on WhatsApp",
      name: "WhatsApp",
      by: "Meta",
      body: "Updates and approvals on WhatsApp, and send Vardaan a photo of a bill to explain.",
      group: "Apps",
      brand: "whatsapp",
      state: "soon",
    },
    {
      id: "sms",
      tagline: "Questions, results and approvals by text message",
      name: "Text messages",
      body: "Questions, results and approvals by SMS. Until then, updates show on your dashboard and by email.",
      group: "Apps",
      glyph: "sms",
      state: "soon",
    },
    {
      id: "search",
      tagline: "Live research, prices and comparisons, with sources",
      name: "Web search",
      by: search === "tavily" ? "Tavily" : search === "brave" ? "Brave Search" : "DuckDuckGo",
      body: "Research, prices and comparisons from the live web, cited in every answer.",
      group: "Knowledge",
      brand: search === "brave" ? "brave" : search === "tavily" ? undefined : "duckduckgo",
      glyph: "search",
      state: "connected",
      detail: search === "duckduckgo" ? "Free, no key. Add Tavily or Brave for better results" : undefined,
      setup: { steps: ["Optional: get a free key from tavily.com or Brave Search and add it to .env.local"], env: ["TAVILY_API_KEY", "BRAVE_API_KEY"] },
    },
    {
      id: "weather",
      tagline: "Current conditions and forecasts for any city",
      name: "Live weather",
      by: "Open-Meteo",
      body: "Current conditions and forecasts for any city, on calls and in your briefings.",
      group: "Knowledge",
      glyph: "weather",
      state: "connected",
      detail: "Free, no key",
    },
  ];
}

const BADGE: Record<State, { label: string; className: string }> = {
  connected: { label: "Connected", className: "border-[#8fcf3c]/30 bg-[#8fcf3c]/12 text-[#c9e877]" },
  available: { label: "Not set up", className: "border-white/10 bg-white/[0.05] text-ink/60" },
  soon: { label: "Coming soon", className: "border-white/10 bg-white/[0.03] text-ink/45" },
};

const GROUPS: { id: Group; sub: string }[] = [
  { id: "Core", sub: "What Vardaan needs to think and to call you." },
  { id: "Apps", sub: "Your calendar, inbox and messaging." },
  { id: "Developer", sub: "Coding work in your repositories." },
  { id: "Knowledge", sub: "Live information from the web." },
];

function GitHubConnect({ connected, onChange }: { connected: boolean; onChange?: () => void }) {
  const [token, setToken] = useState("");
  const [repo, setRepo] = useState("");
  const [pending, setPending] = useState(false);
  const [err, setErr] = useState("");

  async function run(path: string, body?: object) {
    setPending(true);
    setErr("");
    try {
      await api(path, { method: "POST", body: body ? JSON.stringify(body) : undefined });
      setToken("");
      onChange?.();
    } catch (error) {
      setErr((error as Error).message);
    } finally {
      setPending(false);
    }
  }

  if (connected) {
    return (
      <div className="mt-4 flex flex-wrap items-center gap-3 pl-8">
        <button
          onClick={() => confirm("Disconnect GitHub? Vardaan forgets the token.") && run("/api/github/disconnect")}
          disabled={pending}
          className="h-8 cursor-pointer rounded-[9px] border border-white/[0.12] px-3 text-[12.5px] text-ink/70 transition hover:border-[#ff6b5e]/40 hover:text-[#ffb4a8] disabled:opacity-50"
        >
          Disconnect GitHub
        </button>
        {err && <p className="text-[12px] text-[#ffb4a8]">{err}</p>}
      </div>
    );
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void run("/api/github/connect", { token, repo });
      }}
      className="mt-4 grid gap-2.5 pl-8 sm:grid-cols-[1fr_1fr_auto]"
    >
      <input
        value={repo}
        onChange={(e) => setRepo(e.target.value)}
        placeholder="owner/repository"
        autoComplete="off"
        spellCheck={false}
        className="auth-input h-10 min-w-0 rounded-[10px] px-3 font-mono text-[13px] text-ink outline-none"
      />
      <input
        value={token}
        onChange={(e) => setToken(e.target.value)}
        placeholder="github_pat_…"
        type="password"
        autoComplete="off"
        spellCheck={false}
        className="auth-input h-10 min-w-0 rounded-[10px] px-3 font-mono text-[13px] text-ink outline-none"
      />
      <button disabled={pending || !token.trim() || !repo.trim()} className="waitlist-button h-10 cursor-pointer rounded-[10px] px-4 text-[13px] disabled:opacity-50">
        {pending ? "Checking…" : "Connect"}
      </button>
      {err && <p className="text-[12px] text-[#ffb4a8] sm:col-span-3">{err}</p>}
      <p className="text-[11.5px] leading-[17px] text-ink/40 sm:col-span-3">The token stays on the server and is never shown again. Vardaan checks it can write to the repository before saving.</p>
    </form>
  );
}

/** "+ Add integration": a searchable directory of every integration, like a connector gallery. */
function AddIntegration({ items, onPick }: { items: Integration[]; onPick: (id: string) => void }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState<Group | "All">("All");
  const input = useRef<HTMLInputElement>(null);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    const rank: Record<State, number> = { available: 0, connected: 1, soon: 2 };
    return items
      .filter((it) => (group === "All" || it.group === group) && (!q || `${it.name} ${it.by ?? ""} ${it.tagline ?? ""} ${it.body}`.toLowerCase().includes(q)))
      .sort((a, b) => rank[a.state] - rank[b.state]);
  }, [items, query, group]);

  useEffect(() => {
    if (!open) return;
    input.current?.focus();
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", esc);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", esc);
      document.body.style.overflow = overflow;
    };
  }, [open]);

  function choose(it: Integration) {
    if (it.state === "soon") return;
    setOpen(false);
    setQuery("");
    onPick(it.id);
  }

  return (
    <>
      <button onClick={() => setOpen(true)} className="waitlist-button flex h-10 cursor-pointer items-center gap-2 rounded-[11px] px-4 text-[13.5px]">
        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" aria-hidden className="h-3.5 w-3.5">
          <path d="M8 3v10M3 8h10" />
        </svg>
        Add integration
      </button>
      {open && (
        <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/60 px-4 pt-[8vh] backdrop-blur-sm" onMouseDown={(e) => e.target === e.currentTarget && setOpen(false)}>
          <div role="dialog" aria-modal="true" aria-labelledby="browse-title" className="flex max-h-[84vh] w-full max-w-[920px] flex-col overflow-hidden rounded-[18px] border border-white/10 bg-[#171614] shadow-[0_30px_80px_-20px_rgba(0,0,0,0.9)]">
            <div className="flex items-start justify-between gap-4 px-6 pb-4 pt-5">
              <div>
                <h2 id="browse-title" className="text-[19px] font-medium tracking-[-0.01em] text-ink">Browse integrations</h2>
                <p className="mt-1 text-[13px] text-ink/50">Connect the apps Vardaan works with on your calls and tasks.</p>
              </div>
              <button onClick={() => setOpen(false)} aria-label="Close" className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-[8px] text-ink/50 transition hover:bg-white/[0.06] hover:text-ink">
                <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" aria-hidden className="h-4 w-4">
                  <path d="m4 4 8 8M12 4l-8 8" />
                </svg>
              </button>
            </div>
            <div className="flex flex-col gap-3 border-b border-white/[0.07] px-6 pb-4 sm:flex-row sm:items-center">
              <label className="flex h-10 flex-1 items-center gap-2.5 rounded-[10px] border border-white/10 bg-white/[0.03] px-3 focus-within:border-white/25">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" aria-hidden className="h-4 w-4 shrink-0 text-ink/40">
                  <circle cx="10.5" cy="10.5" r="6.5" />
                  <path d="m20 20-4.8-4.8" />
                </svg>
                <input ref={input} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search" aria-label="Search integrations" className="min-w-0 flex-1 bg-transparent text-[14px] text-ink outline-none placeholder:text-ink/35" />
              </label>
              <div className="flex gap-1 overflow-x-auto [scrollbar-width:none]">
                {(["All", ...GROUPS.map((g) => g.id)] as const).map((g) => (
                  <button
                    key={g}
                    onClick={() => setGroup(g)}
                    aria-pressed={group === g}
                    className={`h-8 shrink-0 cursor-pointer rounded-full px-3 text-[12.5px] transition ${group === g ? "bg-white/[0.1] text-ink" : "text-ink/55 hover:text-ink"}`}
                  >
                    {g}
                  </button>
                ))}
              </div>
            </div>
            <div className="overflow-y-auto px-6 py-2">
              {results.length === 0 ? (
                <p className="py-14 text-center text-[13.5px] text-ink/45">No integrations match “{query}”.</p>
              ) : (
                <ul className="grid gap-x-12 sm:grid-cols-2">
                  {results.map((it) => {
                    const soon = it.state === "soon";
                    return (
                      <li key={it.id} className="border-b border-white/[0.08] last:border-b-0 sm:[&:nth-last-child(2):nth-child(odd)]:border-b-0">
                        <button
                          onClick={() => choose(it)}
                          disabled={soon}
                          className="group flex w-full items-start gap-4 rounded-[10px] py-4 text-left transition disabled:cursor-default enabled:cursor-pointer"
                        >
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center pt-0.5">
                            {it.brand ? <BrandLogo brand={it.brand} bare className="h-7 w-7" /> : <BrandLogo glyph={it.glyph} className="h-8 w-8" />}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="flex items-center gap-2">
                              <span className={`truncate text-[15px] font-medium text-ink ${soon ? "" : "group-hover:underline group-hover:underline-offset-4"}`}>{it.name}</span>
                              <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={1.4} aria-label="Verified" className="h-4 w-4 shrink-0 text-ink/50">
                                <path d="M8 1.5 9.6 3l2.2-.2.6 2.1 1.9 1.2-.9 2 .9 2-1.9 1.2-.6 2.1-2.2-.2L8 14.5 6.4 13l-2.2.2-.6-2.1-1.9-1.2.9-2-.9-2 1.9-1.2.6-2.1 2.2.2z" />
                                <path d="m5.6 8.2 1.6 1.6 3.2-3.4" strokeLinecap="round" strokeLinejoin="round" />
                              </svg>
                              {it.state === "connected" && <span className="shrink-0 rounded-[6px] bg-[#8fcf3c]/15 px-2 py-0.5 text-[11.5px] text-[#c9e877]">Connected</span>}
                              {soon && <span className="shrink-0 rounded-[6px] bg-white/[0.07] px-2 py-0.5 text-[11.5px] text-ink/55">Coming soon</span>}
                            </span>
                            <span className={`mt-1 block truncate text-[13.5px] ${soon ? "text-ink/40" : "text-ink/60"}`}>{it.tagline ?? it.body}</span>
                            <span className="mt-1.5 block text-[12.5px] text-ink/40">
                              {it.group === "Core" ? "Core" : it.group === "Knowledge" ? "Knowledge" : it.group === "Developer" ? "Developer" : "App"}
                              {it.by && <> · By {it.by}</>}
                            </span>
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export default function Integrations({ status, onChange }: { status: IntegrationStatus | null; onChange?: () => void }) {
  const [open, setOpen] = useState<string | null>(null);
  const [flash, setFlash] = useState<string | null>(null);
  const items = build(status);

  function pick(id: string) {
    setOpen(id);
    setFlash(id);
    requestAnimationFrame(() => document.getElementById(`integration-${id}`)?.scrollIntoView({ behavior: "smooth", block: "center" }));
    window.setTimeout(() => setFlash((f) => (f === id ? null : f)), 1600);
  }
  const live = items.filter((i) => i.state !== "soon");
  const connected = live.filter((i) => i.state === "connected").length;

  return (
    <div>
      <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-[clamp(26px,3vw,32px)] font-medium leading-[1.15] tracking-[-0.02em] text-ink">Integrations</h1>
          <p className="mt-2 max-w-[560px] text-[14px] leading-[22px] text-ink/55">The services Vardaan uses to call, think, search and get things done.</p>
        </div>
        <div className="flex items-center gap-5">
          <div className="flex flex-col items-end gap-2">
            <span className="text-[12.5px] text-ink/55 tabular-nums">
              {connected} of {live.length} connected
            </span>
            <span className="h-1 w-32 overflow-hidden rounded-full bg-white/[0.08]">
              <span className="block h-full rounded-full bg-[#8fcf3c]" style={{ width: `${(connected / live.length) * 100}%` }} />
            </span>
          </div>
          <AddIntegration items={items} onPick={pick} />
        </div>
      </div>

      <div className="space-y-8">
        {GROUPS.map((g) => (
          <section key={g.id}>
            <div className="mb-3 flex items-baseline gap-3">
              <h2 className="text-[12px] font-medium uppercase tracking-[0.14em] text-ink/45">{g.id}</h2>
              <p className="text-[12.5px] text-ink/35">{g.sub}</p>
            </div>
            <ul className="app-panel divide-y divide-white/[0.06] overflow-hidden">
              {items
                .filter((it) => it.group === g.id)
                .map((it) => {
                  const badge = BADGE[it.state];
                  const isOpen = open === it.id;
                  return (
                    <li key={it.id} id={`integration-${it.id}`} className={`scroll-mt-24 transition-colors duration-700 ${flash === it.id ? "bg-[#8ccbff]/[0.07]" : ""}`}>
                      <div className={`flex flex-col gap-4 px-5 py-4 sm:flex-row sm:items-center ${it.state === "soon" ? "opacity-60" : ""}`}>
                        <div className="flex min-w-0 flex-1 items-start gap-4 sm:items-center">
                          <BrandLogo brand={it.brand} glyph={it.glyph} />
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                              <h3 className="text-[14.5px] font-medium text-ink">{it.name}</h3>
                              {it.by && it.by !== it.name && <span className="text-[12px] text-ink/40">{it.by}</span>}
                            </div>
                            <p className="mt-0.5 text-[13px] leading-[20px] text-ink/55">{it.body}</p>
                            {it.detail && <p className="mt-1 text-[12px] text-ink/40">{it.detail}</p>}
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-2.5 pl-[60px] sm:pl-0">
                          <span className="flex justify-end sm:w-[96px]">
                            <span className={`whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] ${badge.className}`}>{badge.label}</span>
                          </span>
                          {it.setup ? (
                            <button
                              onClick={() => setOpen(isOpen ? null : it.id)}
                              aria-expanded={isOpen}
                              className="h-8 w-[92px] cursor-pointer rounded-[9px] border border-white/[0.12] bg-white/[0.04] text-[12.5px] text-ink/85 transition hover:border-white/25 hover:bg-white/[0.08] hover:text-ink"
                            >
                              {isOpen ? "Close" : it.state === "connected" ? "Details" : "Set up"}
                            </button>
                          ) : (
                            <span aria-hidden className="hidden w-[92px] sm:block" />
                          )}
                        </div>
                      </div>
                      {isOpen && it.setup && (
                        <div className="border-t border-white/[0.06] bg-black/20 px-5 py-4 sm:pl-[80px]">
                          <ol className="space-y-2 text-[13px] leading-[20px] text-ink/70">
                            {it.setup.steps.map((step, k) => (
                              <li key={k} className="flex gap-3">
                                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-white/15 text-[10.5px] text-ink/55 tabular-nums">{k + 1}</span>
                                {step}
                              </li>
                            ))}
                          </ol>
                          {it.connect === "github" && <GitHubConnect connected={it.state === "connected"} onChange={onChange} />}
                          {it.setup.env && (
                            <div className="mt-3 flex flex-wrap gap-1.5 pl-8">
                              {it.setup.env.map((e) => (
                                <code key={e} className="rounded-[6px] bg-white/[0.06] px-2 py-0.5 font-mono text-[11.5px] text-ink/80">
                                  {e}
                                </code>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </li>
                  );
                })}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
