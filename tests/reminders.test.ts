import assert from "node:assert/strict";
import { test } from "node:test";
import { nextDaily, reminderFields, reminderReason } from "../lib/reminders";
import { openingLine, parseContactReason } from "../lib/call-script";

test("relative times become exact due times", () => {
  const before = Date.now();
  const r = reminderFields({ title: "Call me back", inMinutes: 1 });
  assert.ok("fields" in r);
  const due = Date.parse(r.fields.dueAt!);
  assert.ok(due >= before + 59_000 && due <= Date.now() + 61_000);
});

test("a contact reminder normalises the number and keeps a plain name", () => {
  const r = reminderFields({ title: "Take Amlodipine", dueAt: "2026-12-21T14:00:00+05:30", callPhone: "98300 12345", callName: "Maa: mum", repeat: "daily" });
  assert.ok("fields" in r);
  assert.equal(r.fields.callPhone, "+919830012345");
  assert.equal(r.fields.callName, "Maa  mum");
  assert.equal(r.fields.repeat, "daily");
  assert.equal(r.fields.dueAt, "2026-12-21T08:30:00.000Z");
  assert.ok("error" in reminderFields({ title: "x", callPhone: "12" }));
  assert.ok("error" in reminderFields({ title: "  " }));
});

test("edits only change what's given, and empty strings clear", () => {
  const r = reminderFields({ callPhone: "", repeat: "" }, true);
  assert.ok("fields" in r);
  assert.deepEqual(Object.keys(r.fields).sort(), ["callPhone", "repeat"]);
  assert.equal(r.fields.callPhone, undefined);
});

test("daily reminders move to the same time on the next future day", () => {
  assert.equal(nextDaily("2026-12-20T03:00:00.000Z", "2026-12-22T10:00:00.000Z"), "2026-12-23T03:00:00.000Z");
});

test("calls to a contact say whose assistant is calling", () => {
  const reason = reminderReason({ title: "take Metformin after breakfast", callPhone: "+919830012345", callName: "Maa" });
  assert.deepEqual(parseContactReason(reason), { name: "Maa", title: "take Metformin after breakfast" });
  const line = openingLine({ reason, direction: "outbound" }, "Souradeep Pradhan");
  assert.match(line, /^Hello Maa, this is Vardaan, Souradeep's assistant\. Souradeep asked me to remind you: take Metformin/);
  assert.equal(parseContactReason("Reminder: pay rent"), null);
});
