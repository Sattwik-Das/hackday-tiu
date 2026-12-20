import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { GitHubError, mergeCodeTask } from "@/lib/github";

// POST /api/tasks/:id/merge: the user approves a coding task's pull request, so Vardaan merges it.
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  const { id } = await params;
  try {
    return NextResponse.json({ ok: true, ...(await mergeCodeTask(user.id, id)) });
  } catch (err) {
    const message = err instanceof GitHubError ? err.message : "Couldn't merge it. Try again.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
