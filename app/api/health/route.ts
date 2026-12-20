import { database, usesD1 } from "@/lib/storage";
import { NextResponse } from "next/server";
import { provider } from "@/lib/llm";
import { sarvamCallsConfigured } from "@/lib/sarvam-calls";

// Public health check endpoint — no auth required.
// Useful for deployment platforms, uptime monitors, and the README's quick-test step.
export async function GET() {
  let storage = "local";
  if (usesD1()) {
    try {
      // Check the binding and tables without reading user records.
      await database().prepare(`
        SELECT users.password_hash, tasks.steps, memories.fact,
               reminders.due_at, calls.turns, messages.body
        FROM users, tasks, memories, reminders, calls, messages
        LIMIT 0
      `).all();
      storage = "d1";
    } catch {
      storage = "unavailable";
    }
  }
  const ready = storage !== "unavailable" && (!usesD1() || !!process.env.AUTH_SECRET);
  const status = {
    status: ready ? "ok" : "degraded",
    timestamp: new Date().toISOString(),
    version: process.env.npm_package_version ?? "0.1.0",
    services: {
      storage,
      auth: usesD1() && !process.env.AUTH_SECRET ? "not_configured" : "configured",
      ai: provider() ? "configured" : "not_configured",
      telephony: sarvamCallsConfigured() ? "configured" : "not_configured",
    },
  };
  return NextResponse.json(status, { status: ready ? 200 : 503 });
}
