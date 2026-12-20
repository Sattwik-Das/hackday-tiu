import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { insert, newId, now } from "@/lib/db";
import { reminderFields } from "@/lib/reminders";

// Create a reminder. When it is due, Vardaan phones the user, or the person it's for.
export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  const parsed = reminderFields((await req.json().catch(() => null)) ?? {});
  if ("error" in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const reminder = { ...parsed.fields, id: newId(), userId: user.id, title: parsed.fields.title!, createdAt: now() };
  await insert("reminders", reminder);
  return NextResponse.json(reminder);
}
