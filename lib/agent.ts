import { appTools, appsSummary, runAppTool } from "@/lib/app-tools";
import { chat, type ChatMessage, type ToolSpec } from "@/lib/llm";
import { mailConfigured } from "@/lib/mail";
import { list, change, find, insert, newId, now, type Draft, type Task } from "@/lib/db";
import { notifyUser } from "@/lib/phone";
import { webSearch, formatResults } from "@/lib/search";
import { recordTokens } from "@/lib/usage";
import { reminderFields } from "@/lib/reminders";

// The Vardaan agent. Two entry points, matching the product's two modes:
//   talk()    – Talk & Help: a live conversation; replies are short and spoken aloud.
//   runTask() – Call & Cut: works on a task in the background, plans it, drafts what's needed,
//               and stops to ask the user whenever information is missing or approval is needed.
// The agent never sends anything on its own: drafts wait for the user to approve them.

const MAX_STEPS = 12;

const tool = (name: string, description: string, properties: Record<string, unknown>, required: string[]): ToolSpec => ({
  type: "function",
  function: { name, description, parameters: { type: "object", properties, required } },
});

// Tool and prompt text is sent on every model call, so it's kept short: Groq's free tier limits
// tokens per minute, and every word here costs tokens on each step of every call.
const TOOLS = {
  web_search: tool(
    "web_search",
    "Search the web for current facts, news, prices or research. Cite source URLs in written answers.",
    { query: { type: "string" }, limit: { type: "number", description: "1-8, default 3" } },
    ["query"],
  ),
  save_memory: tool("save_memory", "Remember a lasting fact about the user (never passwords or codes).", { fact: { type: "string" } }, ["fact"]),
  set_reminder: tool(
    "set_reminder",
    "Create a reminder; Vardaan phones when it's due. For \"call me in 5 minutes\" use in_minutes. To remind someone else (e.g. Maa's medicine), set call_phone and call_name.",
    {
      title: { type: "string", description: "What to say, e.g. Take the BP tablet (Amlodipine 5 mg) after lunch" },
      in_minutes: { type: "number", description: "Minutes from now. Prefer this for relative times." },
      due_at: { type: "string", description: "ISO 8601 with offset, e.g. 2026-12-21T08:00:00+05:30" },
      call_phone: { type: "string", description: "Only to call someone other than the user" },
      call_name: { type: "string", description: "Their name as they're greeted, e.g. Maa" },
      repeat: { type: "string", enum: ["daily"], description: "Every day at the same time" },
    },
    ["title"],
  ),
  draft_message: tool(
    "draft_message",
    "Draft an email, SMS or WhatsApp for the user to approve. Nothing is sent until they do.",
    {
      channel: { type: "string", enum: ["email", "sms", "whatsapp"] },
      to: { type: "string", description: "Email or phone" },
      subject: { type: "string", description: "Email only" },
      body: { type: "string" },
    },
    ["channel", "to", "body"],
  ),
  update_plan: tool("update_plan", "Record the task's step-by-step plan.", { steps: { type: "array", items: { type: "string" } } }, ["steps"]),
  ask_user: tool("ask_user", "Ask the user for missing information or a decision instead of guessing.", { question: { type: "string" } }, ["question"]),
  start_task: tool(
    "start_task",
    "On a call: hand longer work to the background so the user can hang up. Include every detail they gave.",
    { request: { type: "string" } },
    ["request"],
  ),
  finish: tool(
    "finish",
    "End the task with a short summary and next steps.",
    { summary: { type: "string" }, call_user: { type: "boolean", description: "True if they asked for a call back or results are best explained by phone" } },
    ["summary"],
  ),
};

async function context(userId: string) {
  const [user, facts, upcoming, tasks] = await Promise.all([
    find("users", { id: userId }), list("memories", { userId }), list("reminders", { userId }), list("tasks", { userId }),
  ]);
  const memories = facts.slice(-15);
  const reminders = upcoming.filter(r => !r.calledAt).slice(-5);
  const now = clock();
  return `You are Vardaan, a voice-first AI assistant that gets everyday tasks done.
User: ${user?.name ?? "unknown"} (${user?.email ?? "-"}). Now: ${now}.
Memory: ${memories.length ? memories.map((m) => m.fact).join("; ") : "none"}
Tasks on their dashboard: ${taskList(tasks)}
Reminders: ${reminders.length ? reminders.map((r) => `${r.title}${r.dueAt ? ` (${r.dueAt})` : ""}${r.callPhone ? ` [calls ${r.callName}]` : ""}${r.repeat ? " daily" : ""}`).join("; ") : "none"}
${await appsSummary(userId)}
Rules:
- Reply in the language of the user's latest message. Warm, brief, plain sentences, no markdown.
- On a call, 1-2 short sentences (spoken aloud). For longer work use start_task and say you'll call back.
- Use tools for live facts; never invent numbers, addresses or contacts: ask.
- Reminders: Vardaan phones when they're due. "Call me in N minutes" = set_reminder with in_minutes. To remind someone else (e.g. a parent's medicines), use their number from Memory as call_phone (ask if unknown) and one daily reminder per dose, naming the medicine, each with a due_at clock time (after breakfast 09:00, after lunch 14:00, evening 19:00, bedtime 21:30 unless Memory says otherwise). Tell the user the times.
- Book calendar events only after the user confirms title, time and guests; check clashes first.
- Drafts wait for approval; never say something was sent. Only exception: send_emergency_alert, which sends at once.${mailConfigured() ? " Approved emails are sent automatically." : ""}
- You can't fill forms, pay, or phone businesses: draft what's needed and give next steps. You CAN phone the user or their family with reminders.
- Summarise emails and events: the few that matter, not everything.`;
}

const TASK_STATE: Record<Task["status"], string> = {
  planning: "starting", working: "in progress", needs_input: "needs the user's answer",
  needs_approval: "needs the user's approval", done: "done", failed: "couldn't finish",
};

/**
 * The user's dashboard tasks for the prompt, so "what are my tasks?" works on a call without
 * Google: everything still open, then the last few finished in the past day.
 */
function taskList(tasks: Task[]) {
  const open = tasks.filter((t) => t.status !== "done" && t.status !== "failed").slice(-8);
  const dayAgo = Date.now() - 24 * 60 * 60_000;
  const recent = tasks.filter((t) => t.status === "done" && Date.parse(t.updatedAt) > dayAgo).slice(-3);
  const line = (t: Task) => {
    const extra = t.status === "needs_input" && t.question ? `; asks: ${t.question.slice(0, 100)}` : t.status === "done" && t.summary ? `; ${t.summary.slice(0, 100)}` : "";
    return `${t.request.replace(/\s+/g, " ").slice(0, 90)} (${TASK_STATE[t.status]}${extra})`;
  };
  if (!open.length && !recent.length) return "none";
  return [open.length ? `open: ${open.map(line).join("; ")}` : "nothing open", recent.length ? `done today: ${recent.map(line).join("; ")}` : ""].filter(Boolean).join(". ");
}

/** The time now, in the app's time zone with its UTC offset, so the model can write exact times. */
function clock() {
  const zone = process.env.APP_TIMEZONE || "Asia/Kolkata";
  const d = new Date();
  const readable = d.toLocaleString("en-IN", { timeZone: zone, dateStyle: "full", timeStyle: "short" });
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23", timeZoneName: "longOffset" }).formatToParts(d).map((p) => [p.type, p.value]));
  const offset = (parts.timeZoneName as string).replace("GMT", "") || "+00:00";
  return `${readable} (${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}:${parts.second}${offset}, ${zone})`;
}

function parseArgs(raw: string) {
  try {
    return JSON.parse(raw || "{}") as Record<string, unknown>;
  } catch {
    return {};
  }
}

const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");

/** Cap a tool result before it goes back to the model (saves tokens on every later step). */
const clip = (text: string, max = 1500) => (text.length > max ? `${text.slice(0, max)}
…(trimmed)` : text);

async function saveMemory(userId: string, fact: string) {
  if (!fact) return "No fact given.";
  await insert("memories", { id: newId(), userId, fact, createdAt: now() });
  return "Saved.";
}

async function setReminder(userId: string, args: Record<string, unknown>) {
  const parsed = reminderFields({
    title: args.title, dueAt: args.due_at, inMinutes: args.in_minutes,
    callPhone: args.call_phone, callName: args.call_name, repeat: args.repeat,
  });
  if ("error" in parsed) return parsed.error;
  const r = { ...parsed.fields, id: newId(), userId, title: parsed.fields.title!, createdAt: now() };
  await insert("reminders", r);
  const when = r.dueAt ? new Date(r.dueAt).toLocaleString("en-IN", { timeZone: process.env.APP_TIMEZONE || "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" }) : "no time set";
  return `Reminder set for ${when}${r.repeat ? ", every day" : ""}. Vardaan will phone ${r.callPhone ? `${r.callName} (${r.callPhone})` : "the user"} then.`;
}

function makeDraft(args: Record<string, unknown>): Draft | null {
  const channel = str(args.channel);
  if (channel !== "email" && channel !== "sms" && channel !== "whatsapp") return null;
  const to = str(args.to);
  const body = str(args.body);
  if (!to || !body) return null;
  return { id: newId(), channel, to, subject: str(args.subject) || undefined, body, status: "draft" };
}

// ---------------------------------------------------------------------------------------------
// Talk & Help

export type TalkTurn = { role: "user" | "assistant"; content: string };

export async function talk(userId: string, history: TalkTurn[], on?: { callId?: string }) {
  let tokens = 0;
  try {
    const result = await talkSteps(userId, history, (n) => (tokens += n));
    return { ...result, tokens };
  } finally {
    // Count what was spent even if the model failed partway.
    await recordTokens(userId, tokens, { callId: on?.callId });
  }
}

async function talkSteps(userId: string, history: TalkTurn[], spend: (tokens: number) => void) {
  const messages: ChatMessage[] = [{ role: "system", content: await context(userId) }, ...history.slice(-10)];
  const tools = [TOOLS.web_search, TOOLS.save_memory, TOOLS.set_reminder, TOOLS.draft_message, TOOLS.start_task, ...(await appTools(userId))];
  let createdTaskId: string | undefined;
  // Tasks started during the call; the route runs them in the background after responding.
  const startedTaskIds: string[] = [];

  for (let i = 0; i < MAX_STEPS; i++) {
    const { content, toolCalls, tokens } = await chat(messages, tools, { fast: true });
    spend(tokens);
    if (!toolCalls.length) return { reply: content?.trim() || "Sorry, I didn't catch that.", taskId: createdTaskId, startedTaskIds };

    messages.push({ role: "assistant", content, tool_calls: toolCalls });
    for (const call of toolCalls) {
      const args = parseArgs(call.function.arguments);
      let result = "Unknown tool.";
      const appResult = await runAppTool(userId, call.function.name, args);

      if (appResult !== null) {
        result = appResult;
      } else if (call.function.name === "web_search") {
        const query = str(args.query);
        const limit = typeof args.limit === "number" ? Math.min(8, Math.max(1, args.limit)) : 3;
        if (!query) {
          result = "A search query is required.";
        } else {
          const results = await webSearch(query, limit);
          result = formatResults(results);
        }
      } else if (call.function.name === "save_memory") {
        result = await saveMemory(userId, str(args.fact));
      } else if (call.function.name === "set_reminder") {
        result = await setReminder(userId, args);
      } else if (call.function.name === "start_task") {
        const request = str(args.request);
        if (!request) result = "Describe the task.";
        else {
          const id = newId();
          await insert("tasks", { id, userId, request, status: "planning", steps: [], answers: [], drafts: [], createdAt: now(), updatedAt: now() });
          startedTaskIds.push(id);
          result = "Task started in the background. Tell the user they can hang up and you'll call them back with the results.";
        }
      } else if (call.function.name === "draft_message") {
        const draft = makeDraft(args);
        if (!draft) result = "Draft needs a channel, a recipient and a body.";
        else {
          // Drafts from a conversation land in the task list for the user to approve.
          const lastUser = [...history].reverse().find((t) => t.role === "user")?.content ?? "Draft a message";
          const id = newId();
          await insert("tasks", {
            id,
            userId,
            request: lastUser,
            status: "needs_approval",
            steps: ["Drafted during a call"],
            answers: [],
            drafts: [draft],
            summary: "Drafted during your call. Review and approve to send.",
            createdAt: now(),
            updatedAt: now(),
          });
          createdTaskId = id;
          result = "Draft saved for the user to review and approve.";
        }
      }

      messages.push({ role: "tool", tool_call_id: call.id, content: clip(result) });
    }
  }
  return { reply: "I've noted that. Is there anything else?", taskId: createdTaskId, startedTaskIds };
}

/**
 * A call Vardaan placed to someone else for the user (e.g. Maa's medicine reminder). The person on
 * the line isn't the account owner, so there are no tools and no access to the user's data beyond
 * the reminder itself and memories about it.
 */
export async function talkAsGuest(userId: string, contact: { name: string; title: string }, history: TalkTurn[], on?: { callId?: string }) {
  const [user, facts] = await Promise.all([find("users", { id: userId }), list("memories", { userId })]);
  const first = user?.name?.split(" ")[0] || "the user";
  const words = [contact.name, ...contact.title.split(/\W+/)].filter((w) => w.length >= 4 || w === contact.name).map((w) => w.toLowerCase());
  const related = facts.map((m) => m.fact).filter((f) => words.some((w) => f.toLowerCase().includes(w))).slice(0, 6);
  const system = `You are Vardaan, ${first}'s AI assistant, on a phone call with ${contact.name === "there" ? "someone" : contact.name}, whom ${first} asked you to call.
Reason: ${contact.title}. Now: ${clock()}.
${related.length ? `Notes from ${first}: ${related.join("; ")}` : ""}
Rules: reply in the language they speak; 1-2 short, warm, simple sentences (spoken aloud), no markdown. Help only with this reminder: confirm whether it's done, gently encourage, answer simple questions using the notes. Never give medical advice beyond the notes; for anything worrying, tell them to contact ${first} or a doctor, and call 112 in an emergency. Share nothing else about ${first}. When they've answered, thank them and say goodbye.`;
  let tokens = 0;
  try {
    const { content, tokens: used } = await chat([{ role: "system", content: system }, ...history.slice(-8)], [], { fast: true });
    tokens = used;
    return { reply: content?.trim() || "Sorry, could you say that again?", taskId: undefined, startedTaskIds: [] as string[], tokens };
  } finally {
    await recordTokens(userId, tokens, { callId: on?.callId });
  }
}

// ---------------------------------------------------------------------------------------------
// Call & Cut

/** A task the user cancelled from the dashboard. Background work must stop and leave it alone. */
const cancelled = (t: Task) => t.status === "failed" && t.error === "Cancelled by user.";

/** Apply a change to a task. Returns false (and changes nothing) if it's gone or was cancelled. */
async function updateTask(id: string, patch: Partial<Task> | ((t: Task) => void)) {
  return change("tasks", id, (t) => {
    if (cancelled(t)) return false;
    if (typeof patch === "function") patch(t);
    else Object.assign(t, patch);
    t.updatedAt = now();
    return true;
  });
}

async function isCancelled(id: string) {
  const task = await find("tasks", { id });
  return !task || cancelled(task);
}

export async function runTask(taskId: string) {
  const task = await find("tasks", { id: taskId });
  if (!task || cancelled(task)) return;

  if (!(await updateTask(taskId, { status: "working", question: undefined, error: undefined }))) return;

  const brief = [
    `Task from the user: ${task.request}`,
    ...task.answers.map((a) => `You asked: ${a.question}\nThey answered: ${a.answer}`),
    task.drafts.length ? `Drafts already prepared: ${task.drafts.map((d) => `${d.channel} to ${d.to}`).join(", ")}` : "",
    "Work on this now. First call update_plan, then do the work with your tools. Use web_search for any research. Call ask_user if anything important is missing, otherwise end with finish. Set call_user=true on finish if the user asked to be called with results.",
  ]
    .filter(Boolean)
    .join("\n\n");

  const messages: ChatMessage[] = [
    { role: "system", content: await context(task.userId) },
    { role: "user", content: brief },
  ];
  const tools = [...Object.values(TOOLS), ...(await appTools(task.userId))];
  let tokens = 0;

  try {
    for (let i = 0; i < MAX_STEPS; i++) {
      if (await isCancelled(taskId)) return;
      const { content, toolCalls, tokens: used } = await chat(messages, tools);
      tokens += used;
      if (!toolCalls.length) {
        await finishTask(taskId, content?.trim() || "Done.", false);
        return;
      }
      messages.push({ role: "assistant", content, tool_calls: toolCalls });

      for (const call of toolCalls) {
        const args = parseArgs(call.function.arguments);
        let result = (await runAppTool(task.userId, call.function.name, args)) ?? "Unknown tool.";
        switch (call.function.name) {
          case "web_search": {
            const query = str(args.query);
            const limit = typeof args.limit === "number" ? Math.min(8, Math.max(1, args.limit)) : 3;
            if (!query) {
              result = "A search query is required.";
            } else {
              const results = await webSearch(query, limit);
              result = formatResults(results);
            }
            break;
          }
          case "update_plan": {
            const steps = Array.isArray(args.steps) ? args.steps.map(String).slice(0, 12) : [];
            await updateTask(taskId, { steps });
            result = "Plan recorded.";
            break;
          }
          case "save_memory":
            result = await saveMemory(task.userId, str(args.fact));
            break;
          case "set_reminder":
            result = await setReminder(task.userId, args);
            break;
          case "draft_message": {
            const draft = makeDraft(args);
            if (!draft) result = "Draft needs a channel, a recipient and a body.";
            else {
              await updateTask(taskId, (t) => void t.drafts.push(draft));
              result = "Draft saved for approval.";
            }
            break;
          }
          case "ask_user": {
            const question = str(args.question) || "Can you tell me more?";
            if (!(await updateTask(taskId, { status: "needs_input", question }))) return;
            await notifyUser(task.userId, `Vardaan: ${question}\nAnswer it on your Vardaan dashboard.`);
            return;
          }
          case "finish": {
            const callUser = Boolean(args.call_user);
            await finishTask(taskId, str(args.summary) || "Done.", callUser);
            return;
          }
        }
        messages.push({ role: "tool", tool_call_id: call.id, content: clip(result) });
      }
    }
    await finishTask(taskId, "I've done what I can on this. Review the details below.", false);
  } catch (err) {
    await updateTask(taskId, { status: "failed", error: err instanceof Error ? err.message : "Something went wrong." });
  } finally {
    await recordTokens(task.userId, tokens, { taskId });
  }
}

async function finishTask(taskId: string, summary: string, callUser: boolean) {
  const task = await change("tasks", taskId, (t) => {
    if (cancelled(t)) return null;
    t.summary = summary;
    t.status = t.drafts.some((x) => x.status === "draft") ? "needs_approval" : "done";
    t.updatedAt = now();
    return { ...t };
  });
  if (!task) return;

  // Only finished results are delivered by call. A task waiting for approval always gets the
  // approval message, because a call can't approve drafts.
  if (callUser && task.status === "done") {
    // Call the user to deliver the results over the phone.
    try {
      const { startCall } = await import("@/lib/phone");
      const reason = `Task result: ${task.request.slice(0, 120)}`;
      await startCall(task.userId, reason, taskId);
      return; // The call delivers the result; skip the text notification.
    } catch {
      // Fall through to text notification if call fails.
    }
  }

  await notifyUser(
    task.userId,
    task.status === "needs_approval"
      ? `Vardaan: ${summary}\nOpen your Vardaan dashboard to review and approve it.`
      : `Vardaan: Done. ${summary}`,
  );
}
