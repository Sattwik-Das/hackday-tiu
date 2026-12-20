import { talk, talkAsGuest } from "@/lib/agent";
import { parseContactReason } from "@/lib/call-script";
import { list, now, type CallLog } from "@/lib/db";
import { updateCall } from "@/lib/phone";

// The brain of a phone call. Sarvam's voice agent handles speaking and listening; for each thing the
// caller asks, it posts to /api/sarvam/turn, which calls agentReply(). Work the caller hands off
// keeps running after they hang up.

/** One turn: log what the caller said, ask the agent, then log and return its reply. Never throws. */
export async function agentReply(call: CallLog, speech: string, onTasks: (ids: string[]) => void) {
  // Logging the turn and reading task context don't depend on each other: do both at once.
  const [withUser, taskContext] = await Promise.all([
    updateCall(call.id, (c) => {
      c.silences = 0;
      c.turns.push({ role: "user", content: speech, at: now() });
    }),
    getTaskContext(call),
  ]);
  const contact = parseContactReason(call.reason);

  // Build conversation history (skipping the greeting). If there are linked tasks, prepend their context.
  const rawTurns = (withUser?.turns ?? []).slice(1);
  const history = rawTurns.map(({ role, content }) => ({ role, content }));

  const enrichedHistory = taskContext && history.length > 0
    ? [{ role: "user" as const, content: `[Context: This call was triggered by the following task — ${taskContext}]\n\n${history[0].content}` }, ...history.slice(1)]
    : history;

  let reply: string;
  try {
    // On a call Vardaan placed to someone else for the user, the person speaking isn't the owner.
    const result = contact
      ? await talkAsGuest(call.userId, contact, [{ role: "assistant", content: withUser?.turns[0]?.content ?? "" }, ...history], { callId: call.id })
      : await talk(call.userId, enrichedHistory, { callId: call.id });
    reply = result.reply;
    if (result.startedTaskIds.length) {
      await updateCall(call.id, (c) => void c.taskIds.push(...result.startedTaskIds));
      onTasks(result.startedTaskIds);
    }
  } catch (err) {
    reply = "Sorry, I'm having trouble thinking right now. Please try again in a moment.";
    await updateCall(call.id, (c) => void (c.error = err instanceof Error ? err.message : "Agent error"));
  }

  await updateCall(call.id, (c) => void c.turns.push({ role: "assistant", content: reply, at: now() }));
  return reply;
}

/** Read the summary from any tasks linked to this call, for context injection. */
async function getTaskContext(call: CallLog): Promise<string | null> {
  if (!call.taskIds.length) return null;
  const tasks = (await list("tasks", { userId: call.userId })).filter(t => call.taskIds.includes(t.id) && t.summary);
  if (!tasks.length) return null;
  return tasks.map((t) => `${t.request}: ${t.summary}`).join("; ");
}
