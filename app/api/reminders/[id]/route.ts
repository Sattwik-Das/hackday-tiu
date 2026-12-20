import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { change, remove } from "@/lib/db";
import { reminderFields } from "@/lib/reminders";

// Edit a reminder.
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  const { id } = await params;
  const parsed = reminderFields((await req.json().catch(() => null)) ?? {}, true);
  if ("error" in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const updated = await change("reminders", id, (r) => {
    // Check the edited reminder before touching the stored one: a daily reminder needs a time.
    const next = { ...r, ...parsed.fields };
    if (next.repeat === "daily" && !next.dueAt) return "needs-time" as const;
    if (next.callPhone && !next.callName) next.callName = "there";
    if (!next.callPhone) next.callName = undefined;
    // A new time makes it due again, even if Vardaan already called about it.
    if ("dueAt" in parsed.fields && parsed.fields.dueAt !== r.dueAt) next.calledAt = undefined;
    Object.assign(r, next);
    return { ...r };
  }, user.id);
  if (!updated) return NextResponse.json({ error: "Reminder not found." }, { status: 404 });
  if (updated === "needs-time") return NextResponse.json({ error: "A daily reminder needs a time." }, { status: 400 });
  return NextResponse.json(updated);
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  const { id } = await params;
  await remove("reminders", id, user.id);
  return NextResponse.json({ ok: true });
}
