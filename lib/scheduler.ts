import { now, read, write, type CallLog } from "@/lib/db";
import { startCall } from "@/lib/phone";
import { sarvamCallsConfigured } from "@/lib/sarvam-calls";

// Background loop on the server: when a reminder comes due, Vardaan phones the user about it.
// Runs inside the long-lived Node server (npm run dev / npm start). Serverless hosts need a cron
// job calling the same check instead.

const EVERY_MS = 30_000;

export async function callDueReminders() {
  if (!sarvamCallsConfigured()) return;
  const due = await write((d) => {
    const list = d.reminders.filter((r) => r.dueAt && !r.calledAt && Date.parse(r.dueAt) <= Date.now());
    const withPhone = list.filter((r) => d.users.find((u) => u.id === r.userId)?.phone);
    withPhone.forEach((r) => (r.calledAt = now()));
    return withPhone.map((r) => ({ userId: r.userId, title: r.title }));
  });
  for (const r of due) {
    await startCall(r.userId, `Reminder: ${r.title}`).catch((err) => console.error("reminder call failed", err));
  }
}

// A phone rings for under a minute, and Sarvam reports the outcome soon after. If nothing has come
// back by then, the result is lost (usually because the tunnel to this computer is down).
const RINGING_TIMEOUT_MS = 3 * 60_000;
const LIVE_TIMEOUT_MS = 60 * 60_000;

function isStuck(c: CallLog, t: number) {
  const age = t - Date.parse(c.startedAt);
  return ((c.status === "queued" || c.status === "ringing") && age > RINGING_TIMEOUT_MS) || (c.status === "in-progress" && age > LIVE_TIMEOUT_MS);
}

/**
 * Close calls whose end-of-call webhook never arrived, so they don't sit at "ringing" forever and
 * keep the agent looking busy. If Sarvam's result turns up later, the webhook still overwrites this.
 * Cheap to call often: it only writes when a call is actually stuck.
 */
export async function expireStuckCalls() {
  const t = Date.now();
  if (!(await read((d) => d.calls.some((c) => isStuck(c, t))))) return;
  await write((d) => {
    for (const c of d.calls) {
      if (!isStuck(c, t)) continue;
      const ringing = c.status !== "in-progress";
      c.status = c.turns.length > 1 ? "completed" : ringing ? "no-answer" : "failed";
      c.endedAt ??= now();
      c.error ??= ringing
        ? "Sarvam never reported back on this call. Check that the tunnel is running (npm run phone), then try again."
        : "No call result from Sarvam. Is the tunnel (npm run phone) running?";
    }
  });
}

export function startScheduler() {
  const g = globalThis as unknown as { __vardaanScheduler?: NodeJS.Timeout };
  if (g.__vardaanScheduler) return;
  g.__vardaanScheduler = setInterval(() => {
    void callDueReminders().catch(() => {});
    void expireStuckCalls().catch(() => {});
  }, EVERY_MS);
  void read(() => null); // warm the store
}
