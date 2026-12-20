import { NextResponse, after } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { activeStatuses } from "@/lib/db";
import { provider } from "@/lib/llm";
import { sarvamCallsConfigured } from "@/lib/sarvam-calls";
import { expireStuckCalls } from "@/lib/scheduler";
import { checkCodeTasks } from "@/lib/github";

// GET /api/agent/status — the agent's current disposition for the signed-in user.
// Returns whether the agent is idle, actively working on tasks, or on a call.
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Please log in." }, { status: 401 });

  // The dashboard polls this, so a call whose result never came back is closed as soon as it's due.
  await expireStuckCalls(user.id);
  // Coding jobs are checked against GitHub here too (at most every 25 s each), so the call-back
  // happens even on hosts without the background scheduler.
  after(() => checkCodeTasks(user.id).catch(() => {}));
  const { activeTasks, activeCalls } = await activeStatuses(user.id);

  let agentStatus: string;
  if (!provider()) {
    agentStatus = "Offline";
  } else if (activeCalls.length > 0) {
    const call = activeCalls[0];
    if (call.status === "queued" || call.status === "ringing") {
      agentStatus = "Preparing Call";
    } else {
      agentStatus = "On Call";
    }
  } else if (activeTasks.length > 0) {
    agentStatus = "Executing Task";
  } else {
    agentStatus = "Idle";
  }

  return NextResponse.json({
    status: agentStatus,
    ai: provider()?.name ?? null,
    phone: sarvamCallsConfigured(),
    activeTasks: activeTasks.length,
    activeCalls: activeCalls.length,
  });
}
