import { NextResponse, after } from "next/server";
import { runTask } from "@/lib/agent";
import { parseContactReason } from "@/lib/call-script";
import { change, find, insert, newId, now, type CallLog } from "@/lib/db";
import { normalisePhone } from "@/lib/phone";
import { OUTBOUND_STATUS, toTurns, validSarvamSecret } from "@/lib/sarvam-calls";

// Sarvam posts here when a call ends: for calls Vardaan placed (URL sent with each call) and for
// calls to your Sarvam number (set this URL as the inbound deployment's webhook). Sarvam doesn't
// sign webhooks, so the URL carries ?token=<SARVAM_WEBHOOK_SECRET>.
// Payloads: https://docs.sarvam.ai/voice-agents/api/instant-outbound/webhook-payload

type Payload = {
  attempt_id?: string;
  status?: string;
  interaction_id?: string | null;
  user_phone_number?: string;
  duration?: number | null;
  failure_reason?: string | null;
  start_datetime?: string | null;
  end_datetime?: string | null;
  interaction_transcript?: unknown;
  webhook_config?: { metadata?: Record<string, unknown> | null } | null;
  metadata?: Record<string, unknown> | null;
};

export async function POST(req: Request) {
  if (!validSarvamSecret(new URL(req.url).searchParams.get("token") ?? req.headers.get("authorization"))) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const p = ((await req.json().catch(() => null)) ?? {}) as Payload;
  const ended = p.end_datetime || now();
  const callId = p.webhook_config?.metadata?.vardaan_call_id ?? p.metadata?.vardaan_call_id;

  const existing =
    (typeof callId === "string" ? await find("calls", { id: callId }) : undefined) ??
    (p.attempt_id ? await find("calls", { sarvamAttemptId: p.attempt_id }) : undefined) ??
    (p.interaction_id ? await find("calls", { sarvamInteractionId: p.interaction_id }) : undefined);

  // Set when the call never reached Vardaan: a background task that acts on the transcript.
  type FollowUp = { id: string; userId: string; request: string };
  let followUp: FollowUp | null = null;

  function finish(c: CallLog) {
    // Did Sarvam's agent ever pass anything to Vardaan (ask_vardaan logs the caller's words)?
    const reachedVardaan = c.turns.some((t) => t.role === "user");
    const status: CallLog["status"] = p.status ? (OUTBOUND_STATUS[p.status] ?? "failed") : "completed";
    c.status = status;
    c.endedAt = ended;
    if (p.interaction_id) c.sarvamInteractionId ??= p.interaction_id;
    if (typeof p.duration === "number") c.durationSec = Math.round(p.duration);
    if (p.failure_reason) c.error = p.failure_reason;
    if (status === "completed") c.answeredAt ??= p.start_datetime || ended;
    // Sarvam's transcript is the full record of what was said; prefer it over the turns we logged
    // from tool calls, which only cover what reached Vardaan.
    const transcript = toTurns(p.interaction_transcript, ended);
    if (transcript.length >= c.turns.length) c.turns = transcript;

    // Sarvam's own agent sometimes answers ("Sure, I'll call you back in a minute") without asking
    // Vardaan, so nothing happens. If the call never reached Vardaan, hand what the caller said to
    // a background task. taskIds makes this happen once even if Sarvam retries the webhook.
    const said = c.turns.filter((t) => t.role === "user").map((t) => t.content.trim()).filter(Boolean);
    if (!reachedVardaan && status === "completed" && !c.taskIds.length && !parseContactReason(c.reason) && said.join(" ").length >= 12) {
      const id = newId();
      const ago = Math.max(0, Math.round((Date.now() - Date.parse(ended)) / 1000));
      followUp = {
        id,
        userId: c.userId,
        request: `From your phone call (it ended ${ago}s ago). You said: "${said.join(" ").slice(0, 600)}"\nThe phone assistant may have promised this without doing it. Do anything asked that still needs doing (e.g. "call me in 1 minute" = set_reminder with in_minutes, counted from now). If nothing needs doing, just finish with a one-line summary.`,
      };
      c.taskIds.push(id);
    }
  }
  if (existing) {
    await change("calls", existing.id, finish);
  } else if (!p.attempt_id) {
    const phone = normalisePhone(p.user_phone_number ?? "");
    const user = phone && await find("users", { phone });
    if (user && phone) {
      const call: CallLog = {
        id: newId(), userId: user.id, direction: "inbound", reason: "You called Vardaan",
        phone, status: "in-progress", turns: [], silences: 0, taskIds: [],
        startedAt: p.start_datetime || ended, answeredAt: p.start_datetime || undefined,
      };
      finish(call);
      if (!(await insert("calls", call)) && p.interaction_id) {
        const linked = await find("calls", { sarvamInteractionId: p.interaction_id });
        if (linked) await change("calls", linked.id, finish);
      }
    }
  }
  // (Assigned inside finish(), which TypeScript can't see, hence the cast.)
  const task = followUp as FollowUp | null;
  if (task) {
    await insert("tasks", { id: task.id, userId: task.userId, request: task.request, status: "planning", steps: [], answers: [], drafts: [], createdAt: now(), updatedAt: now() });
    after(() => runTask(task.id));
  }
  return NextResponse.json({ ok: true });
}
