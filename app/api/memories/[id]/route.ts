import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { change, remove } from "@/lib/db";

// Correct something Vardaan remembers.
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  const { id } = await params;
  const body = await req.json().catch(() => null);
  const fact = typeof body?.fact === "string" ? body.fact.trim().slice(0, 500) : "";
  if (!fact) return NextResponse.json({ error: "What should Vardaan remember?" }, { status: 400 });
  const updated = await change("memories", id, (m) => {
    m.fact = fact;
    return { ...m };
  }, user.id);
  if (!updated) return NextResponse.json({ error: "Memory not found." }, { status: 404 });
  return NextResponse.json(updated);
}

// Let the user make Vardaan forget something.
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  const { id } = await params;
  await remove("memories", id, user.id);
  return NextResponse.json({ ok: true });
}
