import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { unlinkGitHub } from "@/lib/github";

// POST /api/github/disconnect: forget the user's GitHub token and repository.
export async function POST() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  await unlinkGitHub(user.id);
  return NextResponse.json({ ok: true });
}
