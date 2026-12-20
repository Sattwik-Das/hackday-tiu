import { change, find, dueReminders, activeCalls, now, type CallLog } from "@/lib/db";
import { startCall } from "@/lib/phone";
import { sarvamCallsConfigured } from "@/lib/sarvam-calls";
import { checkCodeTasks } from "@/lib/github";
import { nextDaily, reminderReason } from "@/lib/reminders";

// Background loop on the server: when a reminder comes due, Vardaan phones the user about it.
// Runs inside the long-lived Node server (npm run dev / npm start). Serverless hosts need a cron
// job calling the same check instead.

const EVERY_MS = 30_000;

export async function callDueReminders() {
  if (!sarvamCallsConfigured()) return;
  const at = now();
  for (const reminder of await dueReminders(at)) {
    if (!reminder.callPhone && !(await find("users", { id: reminder.userId }))?.phone) continue;
    // Claim it first so two servers (or two ticks) never call twice. A daily reminder moves to the
    // same time tomorrow; a one-off is marked called and stays done.
    const claimed = await change("reminders", reminder.id, r => {
      if (r.calledAt || !r.dueAt || Date.parse(r.dueAt) > Date.parse(at)) return false;
      if (r.repeat === "daily") {
        r.dueAt = nextDaily(r.dueAt, at);
        r.lastCalledAt = at;
      } else r.calledAt = at;
      return true;
    });
    if (claimed) {
      await startCall(reminder.userId, reminderReason(reminder), undefined, reminder.callPhone)
        .catch(err => console.error("reminder call failed", err));
    }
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
export async function expireStuckCalls(userId?: string) {
  const t = Date.now();
  for (const call of await activeCalls(userId)) {
    if (!isStuck(call, t)) continue;
    await change("calls", call.id, c => {
      if (!isStuck(c, t)) return;
      const ringing = c.status !== "in-progress";
      c.status = c.turns.length > 1 ? "completed" : ringing ? "no-answer" : "failed";
      c.endedAt ??= now();
      c.error ??= ringing
        ? "Sarvam never reported back on this call. Check that the tunnel is running (npm run phone), then try again."
        : "No call result from Sarvam. Is the tunnel (npm run phone) running?";
    });
  }
}

export function startScheduler() {
  const g = globalThis as unknown as { __vardaanScheduler?: NodeJS.Timeout };
  if (g.__vardaanScheduler) return;
  g.__vardaanScheduler = setInterval(() => {
    void callDueReminders().catch(() => {});
    void expireStuckCalls().catch(() => {});
    void checkCodeTasks().catch(() => {});
  }, EVERY_MS);
}
