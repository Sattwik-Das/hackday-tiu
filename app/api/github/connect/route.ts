import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { GitHubError, linkGitHub } from "@/lib/github";

// POST /api/github/connect { token, repo }: check the token can write to the repo, then link it.
export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  const body = await req.json().catch(() => null);
  try {
    const linked = await linkGitHub(user.id, String(body?.token ?? ""), String(body?.repo ?? ""));
    return NextResponse.json({ ok: true, ...linked });
  } catch (err) {
    const message = err instanceof GitHubError ? err.message : "Couldn't reach GitHub. Try again.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
