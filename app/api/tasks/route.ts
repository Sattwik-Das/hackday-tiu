import { NextResponse, after } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { runTask } from "@/lib/agent";
import { find, list, insert, newId, now } from "@/lib/db";
import { expireStuckCalls } from "@/lib/scheduler";
import { usageView } from "@/lib/usage";

// Everything the console needs for the signed-in user.
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  await expireStuckCalls(user.id);
  const owner = { userId: user.id };
  const [tasks, memories, reminders, calls, messages] = await Promise.all([
    list("tasks", owner), list("memories", owner), list("reminders", owner),
    list("calls", owner), list("messages", owner),
  ]);
  tasks.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  calls.sort((a, b) => b.startedAt.localeCompare(a.startedAt));
  messages.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  // Token usage for the dashboard ring. The session user can be stale, so read it fresh.
  const fresh = await find("users", { id: user.id });
  const data = { tasks, memories, reminders, calls, messages, usage: usageView(fresh) };
  return NextResponse.json(data);
}

// Call & Cut: create a task and let the agent work on it after the response is sent.
export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  const body = await req.json().catch(() => null);
  const request = typeof body?.request === "string" ? body.request.trim().slice(0, 4000) : "";
  if (!request) return NextResponse.json({ error: "Tell Vardaan what you need." }, { status: 400 });

  const id = newId();
  await insert("tasks", { id, userId: user.id, request, status: "planning", steps: [], answers: [], drafts: [], createdAt: now(), updatedAt: now() });
  after(() => runTask(id));
  return NextResponse.json({ id });
}
