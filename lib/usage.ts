import { change, type TokenUsage, type User } from "@/lib/db";
import { DEMO_USER_ID } from "@/lib/demo";

// AI token usage. Every model reply reports how many tokens it used; the agent adds them up per
// task and per call, and to the user's daily and all-time totals, shown as a ring on the dashboard.

const TIME_ZONE = process.env.APP_TIMEZONE || "Asia/Kolkata";
/** The daily amount the dashboard ring fills up to. Not a hard limit. */
export const DAILY_TOKEN_BUDGET = Math.max(1, Number(process.env.DAILY_TOKEN_BUDGET) || 200_000);

/** Today's date in the app's time zone, as YYYY-MM-DD. */
export const today = () => new Date().toLocaleDateString("en-CA", { timeZone: TIME_ZONE });

/** The user's usage as of today (today's count resets at midnight). */
export function usageView(user: Pick<User, "usage"> | null | undefined) {
  const u = user?.usage;
  const day = today();
  return { today: u && u.day === day ? u.today : 0, total: u?.total ?? 0, budget: DAILY_TOKEN_BUDGET };
}

/** Add tokens to the user's totals, and to a task or call if given. Never throws. */
export async function recordTokens(userId: string, tokens: number, on?: { taskId?: string; callId?: string }) {
  if (!tokens || tokens < 0 || userId === DEMO_USER_ID) return;
  const n = Math.round(tokens);
  const day = today();
  try {
    await change("users", userId, (u) => {
      const prev: TokenUsage = u.usage ?? { total: 0, today: 0, day };
      u.usage = { total: prev.total + n, today: (prev.day === day ? prev.today : 0) + n, day };
    });
    if (on?.taskId) await change("tasks", on.taskId, (t) => void (t.tokens = (t.tokens ?? 0) + n));
    if (on?.callId) await change("calls", on.callId, (c) => void (c.tokens = (c.tokens ?? 0) + n));
  } catch (err) {
    console.warn("Couldn't record token usage", err);
  }
}
