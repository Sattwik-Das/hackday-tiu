import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { getPlatformProxy } from "wrangler";
import { find, insert, list, now } from "../lib/db";
import { checkCodeTasks, linkGitHub, mergeCodeTask, parseRepo, startCodeTask } from "../lib/github";

// The coding-task flow end to end on an isolated local D1, against a fake GitHub API:
// connect a repo, hand off a task (opens an issue), the agent pushes a branch, Vardaan opens the
// pull request and asks for approval, then merges it once approved.

type Call = { method: string; path: string; body?: Record<string, unknown> };

function fakeGitHub() {
  const calls: Call[] = [];
  const state = { branch: false, pushedAt: new Date(Date.now() - 10 * 60_000).toISOString(), runsActive: 0, pull: null as null | Record<string, unknown>, merged: false };
  const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json" } });
  const fetchMock = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    assert.equal(url.host, "api.github.com", "only GitHub is called");
    assert.equal(new Headers(init?.headers).get("authorization"), "Bearer test-token");
    const method = init?.method ?? "GET";
    const path = url.pathname + url.search;
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    calls.push({ method, path, body });
    const p = url.pathname;
    if (p === "/user") return json({ login: "octocat" });
    if (p === "/repos/octocat/hello" && method === "GET") return json({ full_name: "octocat/hello", default_branch: "main", permissions: { push: true } });
    if (p === "/repos/octocat/hello/issues" && method === "POST") return json({ number: 7, html_url: "https://github.com/octocat/hello/issues/7" }, 201);
    if (p === "/repos/octocat/hello/pulls" && method === "GET") return json(state.pull ? [state.pull] : []);
    if (p.startsWith("/repos/octocat/hello/git/matching-refs/heads/claude/issue-7-")) return json(state.branch ? [{ ref: "refs/heads/claude/issue-7-20261220" }] : []);
    if (p === "/repos/octocat/hello/actions/runs") return json({ workflow_runs: [...Array(state.runsActive)].map(() => ({ status: "in_progress" })) });
    if (p === "/repos/octocat/hello/commits") return json([{ commit: { committer: { date: state.pushedAt } } }]);
    if (p === "/repos/octocat/hello/pulls" && method === "POST") {
      state.pull = { number: 8, html_url: "https://github.com/octocat/hello/pull/8", title: body.title, body: body.body, head: { ref: body.head }, merged_at: null, state: "open", created_at: now() };
      return json(state.pull, 201);
    }
    if (p === "/repos/octocat/hello/pulls/8" && method === "GET") return json({ ...state.pull, changed_files: 3, additions: 42, deletions: 7, merged: state.merged });
    if (p === "/repos/octocat/hello/pulls/8/merge" && method === "PUT") {
      state.merged = true;
      return json({ merged: true });
    }
    return json({ message: `unexpected ${method} ${p}` }, 500);
  };
  return { calls, state, fetchMock };
}

test("GitHub coding task: issue, branch, pull request, approval, merge", async (t) => {
  const proxy = await getPlatformProxy<CloudflareEnv>({ persist: false, envFiles: [] });
  const key = Symbol.for("__cloudflare-context__");
  Reflect.set(globalThis, key, proxy);
  const realFetch = globalThis.fetch;
  t.after(async () => {
    globalThis.fetch = realFetch;
    Reflect.deleteProperty(globalThis, key);
    await proxy.dispose();
  });
  process.env.VARDAAN_STORAGE = "d1";
  for (const file of readdirSync("migrations").filter((f) => f.endsWith(".sql")).sort()) {
    const sql = readFileSync(join("migrations", file), "utf8");
    await proxy.env.DB.batch(sql.split(";").filter((s) => s.trim()).map((s) => proxy.env.DB.prepare(s)));
  }

  assert.equal(parseRepo("https://github.com/octocat/hello.git"), "octocat/hello");
  assert.equal(parseRepo("not a repo"), null);

  const gh = fakeGitHub();
  globalThis.fetch = gh.fetchMock as typeof fetch;
  const userId = "u1";
  await insert("users", { id: userId, name: "Test", email: "test@example.org", passwordHash: "x", createdAt: now() });

  // Connect: the token is checked, and stored only on the server.
  assert.deepEqual(await linkGitHub(userId, " test-token ", "octocat/hello"), { login: "octocat", repo: "octocat/hello" });
  assert.equal((await find("users", { id: userId }))?.github?.token, "test-token");

  // Hand off: an issue addressed to the coding agent, tracked as a working task.
  const reply = await startCodeTask(userId, "Fix login", "Fix the login redirect loop on Safari");
  assert.match(reply, /issue #7/);
  const issue = gh.calls.find((c) => c.method === "POST" && c.path === "/repos/octocat/hello/issues");
  assert.match(String(issue?.body?.body), /^@claude Fix the login redirect loop on Safari/);
  let [task] = await list("tasks", { userId });
  assert.equal(task.status, "working");
  assert.equal(task.code?.state, "queued");

  // Nothing yet: still waiting.
  await checkCodeTasks(userId);
  [task] = await list("tasks", { userId });
  assert.equal(task.code?.state, "queued");
  assert.ok(task.code?.checkedAt);

  // The agent pushed a branch and its run finished: Vardaan opens the pull request (after the 25 s throttle).
  gh.state.branch = true;
  await checkCodeTasks(userId);
  assert.equal(gh.calls.filter((c) => c.method === "POST" && c.path === "/repos/octocat/hello/pulls").length, 0, "throttled");
  await proxy.env.DB.prepare("UPDATE tasks SET code_job = json_remove(code_job, '$.checkedAt') WHERE id = ?").bind(task.id).run();
  await checkCodeTasks(userId);
  const opened = gh.calls.find((c) => c.method === "POST" && c.path === "/repos/octocat/hello/pulls");
  assert.equal(opened?.body?.head, "claude/issue-7-20261220");
  assert.equal(opened?.body?.base, "main");
  assert.match(String(opened?.body?.body), /Closes #7/);

  [task] = await list("tasks", { userId });
  assert.equal(task.status, "needs_approval");
  assert.equal(task.code?.state, "pr_open");
  assert.equal(task.code?.prNumber, 8);
  assert.equal(task.code?.changedFiles, 3);
  // Phone calls aren't configured in the test, so the user is told by message instead.
  assert.ok((await list("messages", { userId })).some((m) => /pull request #8/.test(m.body)));
  assert.equal(gh.calls.filter((c) => c.path.endsWith("/merge")).length, 0, "nothing merged without approval");

  // Approve: merged, and the task is done.
  assert.deepEqual(await mergeCodeTask(userId, task.id), { already: false, prNumber: 8 });
  [task] = await list("tasks", { userId });
  assert.equal(task.status, "done");
  assert.equal(task.code?.state, "merged");
  await assert.rejects(mergeCodeTask("someone-else", task.id), /No pull request/);
});
