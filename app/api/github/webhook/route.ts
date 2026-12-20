import { NextResponse, after } from "next/server";
import { createHmac, timingSafeEqual } from "crypto";
import { checkCodeTasks } from "@/lib/github";

// POST /api/github/webhook: optional. GitHub tells Vardaan when a branch, pull request or workflow
// run changes, so a finished coding job is noticed at once instead of on the next check. The payload
// is only a nudge: Vardaan re-reads everything from the GitHub API with the user's own token.
// Needs GITHUB_WEBHOOK_SECRET, the same secret set on the repository's webhook.
export async function POST(req: Request) {
  const secret = process.env.GITHUB_WEBHOOK_SECRET?.trim();
  if (!secret) return NextResponse.json({ error: "Webhook not configured." }, { status: 404 });
  const raw = await req.text();
  const sent = req.headers.get("x-hub-signature-256") ?? "";
  const expected = `sha256=${createHmac("sha256", secret).update(raw).digest("hex")}`;
  const ok = sent.length === expected.length && timingSafeEqual(Buffer.from(sent), Buffer.from(expected));
  if (!ok) return NextResponse.json({ error: "Bad signature." }, { status: 401 });
  after(() => checkCodeTasks());
  return NextResponse.json({ ok: true });
}
