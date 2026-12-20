import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { randomBytes } from "node:crypto";
import test from "node:test";
import { getPlatformProxy } from "wrangler";
import { GET as health } from "../app/api/health/route";
import { POST as signup } from "../app/api/auth/signup/route";
import { POST as login } from "../app/api/auth/login/route";
import { POST as webhook } from "../app/api/sarvam/webhook/route";
import { change, find, insert, list, remove, now, activeCalls, dueReminders } from "../lib/db";

test("Vardaan signup, dashboard and call data on an isolated local D1", async t => {
  const proxy = await getPlatformProxy<CloudflareEnv>({ persist: false, envFiles: [] });
  const key = Symbol.for("__cloudflare-context__");
  Reflect.set(globalThis, key, proxy);
  t.after(async () => {
    Reflect.deleteProperty(globalThis, key);
    await proxy.dispose();
  });
  process.env.VARDAAN_STORAGE = "d1";
  process.env.AUTH_SECRET = randomBytes(32).toString("hex");
  process.env.SARVAM_WEBHOOK_SECRET = randomBytes(32).toString("hex");
  const db = proxy.env.DB;
  const schema = readFileSync("migrations/0001_vardaan.sql", "utf8");
  const migrate = () => db.batch(schema.split(";").filter(s => s.trim()).map(s => db.prepare(s)));
  assert.equal((await health()).status, 503);
  await migrate();
  await migrate();
  // Later migrations add columns, so they run once, in order.
  const later = readdirSync("migrations").filter(f => f.endsWith(".sql") && f !== "0001_vardaan.sql").sort();
  for (const file of later) {
    const sql = readFileSync(join("migrations", file), "utf8");
    await db.batch(sql.split(";").filter(s => s.trim()).map(s => db.prepare(s)));
  }

  assert.equal((await health()).status, 200);
  const body = { name: "Test", email: "Test@example.org", password: "sample only" };
  const request = (data: object) => new Request("https://test.invalid/", {
    method: "POST", body: JSON.stringify(data),
    headers: { authorization: "Bearer " + process.env.SARVAM_WEBHOOK_SECRET },
  });
  const secret = process.env.AUTH_SECRET;
  delete process.env.AUTH_SECRET;
  await assert.rejects(signup(request(body)), /AUTH_SECRET/);
  assert.equal(await find("users", { email: "test@example.org" }), undefined);
  process.env.AUTH_SECRET = secret;
  const response = await signup(request(body));
  assert.equal(response.status, 200);
  assert.ok(response.cookies.has("vardaan_session"));
  assert.equal((await signup(request(body))).status, 409);
  assert.equal((await login(request(body))).status, 200);
  assert.equal((await login(request({ ...body, password: "incorrect" }))).status, 401);
  const user = await find("users", { email: "test@example.org" });
  assert.ok(user && user.passwordHash !== body.password);
  const owner = { userId: user.id };
  const createdAt = now();
  await change("users", user.id, u => {
    u.phone = "+919000000001";
    u.google = { email: user.email, accessToken: "test", refreshToken: "test", scopes: ["scope"], expiresAt: 0, connectedAt: createdAt };
  });
  assert.deepEqual((await find("users", { id: user.id }))?.google?.scopes, ["scope"]);
  await change("users", user.id, u => { delete u.google; });
  assert.equal((await find("users", { id: user.id }))?.google, undefined);
  await change("users", user.id, u => {
    u.github = { login: "octocat", token: "test", repo: "octocat/hello", defaultBranch: "main", connectedAt: createdAt };
  });
  assert.equal((await find("users", { id: user.id }))?.github?.repo, "octocat/hello");
  await insert("tasks", { ...owner, id: "code", request: "fix the bug", status: "working", steps: [], drafts: [], answers: [],
    code: { repo: "octocat/hello", issueNumber: 7, issueUrl: "https://github.com/octocat/hello/issues/7", state: "queued", startedAt: createdAt },
    createdAt, updatedAt: createdAt });
  await change("tasks", "code", t => { t.code!.state = "pr_open"; t.code!.prNumber = 8; }, user.id);
  const coded = await find("tasks", { id: "code" });
  assert.equal(coded?.code?.prNumber, 8);
  assert.equal(coded?.code?.state, "pr_open");
  await change("users", user.id, u => { delete u.github; });
  assert.equal((await find("users", { id: user.id }))?.github, undefined);
  await insert("tasks", { ...owner, id: "t", request: "draft", status: "planning",
    createdAt, updatedAt: createdAt, steps: [], drafts: [], answers: [] });
  await change("tasks", "t", task => { task.status = "failed"; }, "other");
  assert.equal((await find("tasks", { id: "t" }))?.status, "planning");
  await Promise.all(["a","b"].map(step => change("tasks", "t", task => task.steps.push(step))));
  assert.deepEqual((await find("tasks", { id: "t" }))?.steps.sort(), ["a", "b"]);
  await change("tasks", "t", task => {
    task.answers.push({ question: "Which day?", answer: "Friday" });
    task.drafts.push({ id: "d", channel: "email", to: user.email, body: "hello", status: "draft" });
  }, user.id);
  const saved = await find("tasks", { id: "t", userId: user.id });
  assert.equal(saved?.answers[0].answer, "Friday");
  assert.equal(saved?.drafts[0].body, "hello");
  await insert("memories", { ...owner, id: "m", fact: "It's Friday", createdAt });
  await remove("memories", "m", "other");
  assert.equal((await list("memories", owner)).length, 1);
  await remove("memories", "m", user.id);
  assert.equal((await list("memories", owner)).length, 0);
  await insert("reminders", { ...owner, id: "r", title: "ring", dueAt: createdAt, createdAt });
  assert.equal((await dueReminders(now())).length, 1);
  await change("reminders", "r", r => { r.calledAt = now(); });
  assert.equal((await dueReminders(now())).length, 0);
  // A daily reminder that phones someone else keeps its contact and moves forward instead of closing.
  await insert("reminders", { ...owner, id: "maa", title: "Take Metformin", dueAt: createdAt, callPhone: "+919830012345", callName: "Maa", repeat: "daily", createdAt });
  await change("reminders", "maa", r => { r.dueAt = new Date(Date.now() + 86_400_000).toISOString(); r.lastCalledAt = now(); }, user.id);
  const maa = await find("reminders", { id: "maa" });
  assert.equal(maa?.callPhone, "+919830012345");
  assert.equal(maa?.repeat, "daily");
  assert.ok(maa?.lastCalledAt && !maa.calledAt);
  assert.equal((await dueReminders(now())).length, 0);
  await change("reminders", "maa", r => { r.callPhone = undefined; r.callName = undefined; }, user.id);
  assert.equal((await find("reminders", { id: "maa" }))?.callPhone, undefined);
  await insert("messages", { ...owner, id: "n", direction: "outbound", body: "done", status: "sent", createdAt });
  assert.equal((await list("messages", { userId: "other" })).length, 0);
  await insert("calls", { ...owner, id: "c", phone: "+919000000001", direction: "outbound", status: "ringing",
    reason: "test", startedAt: now(), turns: [], silences: 0, taskIds: ["t"], sarvamAttemptId: "attempt" });
  assert.equal((await activeCalls(user.id)).length, 1);
  await webhook(request({ attempt_id: "attempt", interaction_id: "interaction", duration: 17 }));
  const call = await find("calls", { sarvamInteractionId: "interaction" });
  assert.equal(call?.durationSec, 17);
  assert.deepEqual(call?.taskIds, ["t"]);
  assert.equal((await activeCalls(user.id)).length, 0);
  assert.ok((await list("tasks", { userId: "demo" })).length);
  assert.equal(await db.prepare("SELECT id FROM users WHERE id = 'demo'").first(), null);
});
