"use client";

import { useState } from "react";
import { api } from "@/components/dashboard/api";
import { TokenChip } from "@/components/dashboard/TokenRing";
import type { CodeJob, Draft, Task } from "@/lib/db";

export const STATUS: Record<Task["status"], { label: string; tone: string; dot: string }> = {
  planning: { label: "Planning", tone: "bg-white/10 text-ink/80", dot: "bg-white/60" },
  working: { label: "Working", tone: "bg-[#8ccbff]/15 text-[#b9e0ff]", dot: "bg-[#8ccbff]" },
  needs_input: { label: "Needs your answer", tone: "bg-[#f6e27a]/15 text-[#f6e27a]", dot: "bg-[#f6e27a]" },
  needs_approval: { label: "Needs approval", tone: "bg-[#f6e27a]/15 text-[#f6e27a]", dot: "bg-[#f6e27a]" },
  done: { label: "Done", tone: "bg-[#8fcf3c]/15 text-[#c9e877]", dot: "bg-[#c9e877]" },
  failed: { label: "Couldn't finish", tone: "bg-[#ff5d6e]/15 text-[#ffb4a8]", dot: "bg-[#ffb4a8]" },
};

export const needsYou = (t: Task) => t.status === "needs_input" || t.status === "needs_approval";
export const inProgress = (t: Task) => t.status === "planning" || t.status === "working";
export const canCancel = (t: Task) => t.status === "planning" || t.status === "working" || t.status === "needs_input";

/** The agent's plan, folded away once the task needs you or is done, so the question stays on top. */
function Plan({ steps, open }: { steps: string[]; open: boolean }) {
  const [show, setShow] = useState(open);
  return (
    <div className="mt-3">
      <button
        type="button"
        onClick={() => setShow((v) => !v)}
        aria-expanded={show}
        className="inline-flex cursor-pointer items-center gap-1.5 rounded-[8px] py-1 text-[12.5px] text-ink/50 transition hover:text-ink/80"
      >
        <svg viewBox="0 0 16 16" className={`h-3 w-3 transition-transform ${show ? "rotate-90" : ""}`} fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
          <path d="M6 3.5 10.5 8 6 12.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        Plan · {steps.length} {steps.length === 1 ? "step" : "steps"}
      </button>
      {show && (
        <ol className="mt-2 space-y-1.5 border-l border-white/10 pl-3.5 text-[13px] leading-[20px] text-ink/60">
          {steps.map((step, i) => (
            <li key={i} className="flex gap-2">
              <span className="w-4 shrink-0 text-right tabular-nums text-ink/35">{i + 1}.</span>
              <span>{step}</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

function ago(iso: string) {
  const s = Math.max(1, Math.round((Date.now() - Date.parse(iso)) / 1000));
  if (s < 60) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  return new Date(iso).toLocaleDateString();
}

export default function TaskCard({ task, onChange, onToast }: { task: Task; onChange: () => void; onToast?: (msg: string) => void }) {
  const [answer, setAnswer] = useState("");
  const [err, setErr] = useState("");
  const [cancelling, setCancelling] = useState(false);
  const s = STATUS[task.status];

  async function sendAnswer(e: React.FormEvent) {
    e.preventDefault();
    try {
      await api(`/api/tasks/${task.id}/answer`, { method: "POST", body: JSON.stringify({ answer }) });
      setAnswer("");
      onChange();
    } catch (error) {
      setErr((error as Error).message);
    }
  }

  async function cancelTask() {
    if (!confirm("Cancel this task?")) return;
    setCancelling(true);
    try {
      await api(`/api/tasks/${task.id}/cancel`, { method: "POST" });
      onToast?.("Task cancelled.");
      onChange();
    } catch (error) {
      setErr((error as Error).message);
    } finally {
      setCancelling(false);
    }
  }

  async function callMeAboutTask() {
    try {
      await api("/api/calls/request", {
        method: "POST",
        body: JSON.stringify({ reason: `Task result: ${task.request.slice(0, 120)}`, taskId: task.id }),
      });
      onToast?.("Calling you now — pick up your phone!");
    } catch (error) {
      onToast?.((error as Error).message);
    }
  }

  return (
    <article className="rounded-[16px] border border-white/10 bg-white/[0.025] p-5">
      {/* Status, age and AI usage on one quiet row; the request gets the full width below. */}
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-[12px] text-ink/45">
        <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-[3px] text-[11.5px] font-medium ${s.tone}`}>
          <span className={`h-1.5 w-1.5 rounded-full ${s.dot} ${inProgress(task) ? "animate-pulse" : ""}`} />
          {s.label}
        </span>
        <span className="whitespace-nowrap">{ago(task.createdAt)}</span>
        <TokenChip tokens={task.tokens} />
      </div>
      <p className="mt-2.5 text-[16px] font-medium leading-[23px] tracking-[-0.01em] text-ink [overflow-wrap:anywhere]">{task.request}</p>

      {task.steps.length > 0 && <Plan steps={task.steps} open={inProgress(task)} />}

      {task.status === "needs_input" && task.question && (
        <form onSubmit={sendAnswer} className="mt-4 rounded-[12px] border border-[#f6e27a]/20 bg-[#f6e27a]/[0.04] p-3.5">
          <p className="text-[11px] font-medium uppercase tracking-[0.08em] text-[#f6e27a]/70">Vardaan asks</p>
          <p className="mt-1 text-[14px] leading-[21px] text-[#fbefb0]">{task.question}</p>
          <div className="mt-2.5 flex gap-2">
            <input
              value={answer}
              onChange={(e) => setAnswer(e.target.value)}
              placeholder="Your answer"
              className="auth-input h-10 min-w-0 flex-1 rounded-[10px] px-3 text-[14px] text-ink outline-none"
            />
            <button disabled={!answer.trim()} className="waitlist-button h-10 cursor-pointer rounded-[10px] px-4 text-[13px] disabled:opacity-50">
              Reply
            </button>
          </div>
        </form>
      )}

      {task.code && <CodeCard taskId={task.id} job={task.code} onChange={onChange} onToast={onToast} />}

      {task.drafts.map((d) => (
        <DraftCard key={d.id} taskId={task.id} draft={d} onChange={onChange} />
      ))}

      {task.summary && <p className="mt-4 text-[13px] leading-[20px] text-ink/70">{task.summary}</p>}
      {(task.error || err) && <p className="mt-3 text-[13px] text-[#ffb4a8]">{task.error || err}</p>}

      {/* Action row */}
      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-white/[0.07] pt-3">
        {task.status === "done" && (
          <button
            onClick={callMeAboutTask}
            className="flex items-center gap-1.5 rounded-[8px] bg-[#8ccbff]/10 px-3 py-1.5 text-[12px] text-[#b9e0ff] transition hover:bg-[#8ccbff]/20"
          >
            <PhoneIcon /> Call me about this
          </button>
        )}
        {canCancel(task) && (
          <button
            onClick={cancelTask}
            disabled={cancelling}
            className="ml-auto flex items-center gap-1.5 rounded-[8px] px-3 py-1.5 text-[12px] text-ink/45 transition hover:text-[#ffb4a8] disabled:opacity-50"
          >
            Cancel task
          </button>
        )}
      </div>
    </article>
  );
}

function PhoneIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className="h-3.5 w-3.5" aria-hidden>
      <path d="M21 16.4v2.7a1.9 1.9 0 0 1-2.1 1.9 18.8 18.8 0 0 1-8.2-2.9 18.5 18.5 0 0 1-5.7-5.7A18.8 18.8 0 0 1 2.1 4.1 1.9 1.9 0 0 1 4 2h2.7a1.9 1.9 0 0 1 1.9 1.6c.1.9.4 1.8.7 2.7a1.9 1.9 0 0 1-.4 2L7.7 9.4a15.2 15.2 0 0 0 5.7 5.7l1.1-1.1a1.9 1.9 0 0 1 2-.4c.9.3 1.8.6 2.7.7a1.9 1.9 0 0 1 1.8 2.1z" />
    </svg>
  );
}

function CodeCard({ taskId, job, onChange, onToast }: { taskId: string; job: CodeJob; onChange: () => void; onToast?: (msg: string) => void }) {
  const [pending, setPending] = useState(false);
  const [err, setErr] = useState("");

  async function merge() {
    if (!confirm(`Merge pull request #${job.prNumber} into ${job.repo}?`)) return;
    setPending(true);
    setErr("");
    try {
      await api(`/api/tasks/${taskId}/merge`, { method: "POST" });
      onToast?.(`Merged pull request #${job.prNumber}.`);
      onChange();
    } catch (error) {
      setErr((error as Error).message);
    } finally {
      setPending(false);
    }
  }

  const state = {
    queued: { text: "The coding agent is working on it", tone: "text-[#b9e0ff]" },
    pr_open: { text: "Pull request ready for your review", tone: "text-[#f6e27a]" },
    merged: { text: "Merged", tone: "text-[#c9e877]" },
    replied: { text: "The agent replied without changing code", tone: "text-ink/60" },
    failed: { text: "No code came back", tone: "text-[#ffb4a8]" },
  }[job.state];

  return (
    <div className="mt-4 rounded-[12px] border border-white/10 bg-black/20 p-3.5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px]">
        <span className="flex items-center gap-1.5 text-ink/80">
          <GitHubMark />
          <span className="font-mono">{job.repo}</span>
        </span>
        <a href={job.issueUrl} target="_blank" rel="noopener noreferrer" className="text-ink/50 underline-offset-2 hover:text-ink hover:underline">
          Issue #{job.issueNumber}
        </a>
        {job.prUrl && (
          <a href={job.prUrl} target="_blank" rel="noopener noreferrer" className="text-ink/50 underline-offset-2 hover:text-ink hover:underline">
            Pull request #{job.prNumber}
          </a>
        )}
      </div>
      <p className={`mt-2 flex items-center gap-2 text-[13px] ${state.tone}`}>
        {job.state === "queued" && <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#8ccbff]" />}
        {state.text}
      </p>
      {job.prTitle && (
        <p className="mt-1.5 text-[13px] text-ink/80">
          {job.prTitle}
          {job.changedFiles !== undefined && (
            <span className="ml-2 text-[12px] tabular-nums text-ink/45">
              {job.changedFiles} file{job.changedFiles === 1 ? "" : "s"} <span className="text-[#8fcf3c]">+{job.additions}</span> <span className="text-[#ff8a7a]">−{job.deletions}</span>
            </span>
          )}
        </p>
      )}
      {job.state === "pr_open" && (
        <div className="mt-3 flex flex-wrap gap-2">
          <button onClick={merge} disabled={pending} className="waitlist-button h-9 cursor-pointer rounded-[9px] px-3.5 text-[13px] disabled:opacity-60">
            {pending ? "Merging…" : "Approve & merge"}
          </button>
          {job.prUrl && (
            <a href={`${job.prUrl}/files`} target="_blank" rel="noopener noreferrer" className="flex h-9 items-center rounded-[9px] px-3 text-[13px] text-ink/60 hover:text-ink">
              Review changes
            </a>
          )}
        </div>
      )}
      {err && <p className="mt-2 text-[12px] text-[#ffb4a8]">{err}</p>}
    </div>
  );
}

function GitHubMark() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className="h-3.5 w-3.5" aria-hidden>
      <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" />
    </svg>
  );
}

function DraftCard({ taskId, draft, onChange }: { taskId: string; draft: Draft; onChange: () => void }) {
  const [body, setBody] = useState(draft.body);
  const [pending, setPending] = useState(false);
  const [err, setErr] = useState("");
  const label = draft.channel === "email" ? "Email" : draft.channel === "sms" ? "SMS" : "WhatsApp";

  async function act(action: "approve" | "discard") {
    setPending(true);
    setErr("");
    try {
      const { link } = await api<{ link?: string }>(`/api/tasks/${taskId}/drafts/${draft.id}`, {
        method: "POST",
        body: JSON.stringify({ action, body }),
      });
      if (link) window.open(link, "_blank", "noopener");
      onChange();
    } catch (error) {
      setErr((error as Error).message);
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="mt-4 rounded-[12px] border border-white/10 bg-black/20 p-3.5">
      <p className="text-[12px] text-ink/55">
        {label} to <span className="text-ink/85">{draft.to}</span>
        {draft.subject && <> · {draft.subject}</>}
      </p>
      {draft.status === "draft" ? (
        <>
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            rows={5}
            className="auth-input mt-2 w-full resize-y rounded-[10px] px-3 py-2 text-[13px] leading-[20px] text-ink outline-none"
          />
          <div className="mt-2.5 flex gap-2">
            <button onClick={() => act("approve")} disabled={pending} className="waitlist-button h-9 cursor-pointer rounded-[9px] px-3.5 text-[13px] disabled:opacity-60">
              {draft.channel === "email" ? "Approve & send" : `Open in ${label}`}
            </button>
            <button onClick={() => act("discard")} disabled={pending} className="h-9 cursor-pointer rounded-[9px] px-3 text-[13px] text-ink/60 hover:text-ink">
              Discard
            </button>
          </div>
        </>
      ) : (
        <p className="mt-2 whitespace-pre-wrap text-[13px] leading-[20px] text-ink/70">{draft.body}</p>
      )}
      {draft.status === "sent" && <p className="mt-2 text-[12px] text-[#c9e877]">Sent by Vardaan</p>}
      {draft.status === "approved" && <p className="mt-2 text-[12px] text-[#c9e877]">Approved and opened in your {label} app</p>}
      {(draft.error || err) && <p className="mt-2 text-[12px] text-[#ffb4a8]">{draft.error || err}</p>}
    </div>
  );
}
