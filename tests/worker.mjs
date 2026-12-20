import { getPlatformProxy, unstable_dev } from "wrangler";
import { mkdtempSync, readFileSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomBytes } from "node:crypto";
import assert from "node:assert/strict";

// A separate local database for each run. Never bind to remote resources.
const persistTo = mkdtempSync(join(tmpdir(), "vardaan-d1-"));
const proxy = await getPlatformProxy({ persist: { path: join(persistTo, "v3") }, envFiles: [] });
try {
  for (const file of readdirSync("migrations").filter(f => f.endsWith(".sql")).sort()) {
    const sql = readFileSync(join("migrations", file), "utf8");
    await proxy.env.DB.batch(sql.split(";").filter(s => s.trim()).map(s => proxy.env.DB.prepare(s)));
  }
} finally {
  await proxy.dispose();
}

const worker = await unstable_dev(".open-next/worker.js", {
  logLevel: "error", local: true, persist: true, persistTo, ip: "127.0.0.1", port: 0, envFiles: [],
  vars: { AUTH_SECRET: randomBytes(32).toString("hex"), VARDAAN_STORAGE: "d1" },
  experimental: { disableExperimentalWarning: true, watch: false },
});
try {
  const request = async (path, cookie = "", data, expected = 200) => {
    const response = await worker.fetch("/api/" + path, {
      method: data ? "POST" : "GET",
      headers: { cookie, "Content-Type": "application/json" },
      body: data ? JSON.stringify(data) : undefined,
    });
    const text = await response.text();
    assert.equal(response.status, expected, path + " " + response.status + " " + text.slice(0, 240));
    return { data: JSON.parse(text), cookie: response.headers.get("set-cookie")?.split(";")[0] };
  };
  const first = { name: "One", email: "one@example.org", password: "test-account" };
  assert.equal((await request("health")).data.services.storage, "d1");
  await request("tasks", "", undefined, 401);
  await request("auth/signup", "", first);
  const { cookie } = await request("auth/login", "", first);
  assert.ok(cookie);
  await request("profile", cookie, { phone: "+919000000001", lang: "en-IN" });
  await request("memories", cookie, { fact: "Only user one" });
  await request("reminders", cookie, { title: "Local reminder" });
  await request("agent/status", cookie);
  const dashboard = (await request("tasks", cookie)).data;
  assert.equal(dashboard.memories[0].fact, "Only user one");
  assert.equal(dashboard.reminders[0].title, "Local reminder");
  const other = await request("auth/signup", "", { ...first, email: "other@example.org" });
  assert.deepEqual((await request("tasks", other.cookie)).data.memories, []);
  await request("profile", other.cookie, { phone: "+919000000001" }, 409);
  console.log("Worker HTTP signup, login, profile, dashboard and account isolation passed.");
} finally {
  await worker.stop();
}

// Reopen the same local D1 after shutdown to verify the Worker persisted its writes.
const reopened = await getPlatformProxy({ persist: { path: join(persistTo, "v3") }, envFiles: [] });
try {
  const saved = await reopened.env.DB.prepare(
    "SELECT m.fact FROM memories m JOIN users u ON u.id = m.user_id WHERE u.email = ?"
  ).bind("one@example.org").first();
  assert.equal(saved?.fact, "Only user one");
  console.log("D1 data persisted after stopping the Worker.");
} finally {
  await reopened.dispose();
}
