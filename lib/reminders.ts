import { normalisePhone } from "@/lib/phone";
import type { Reminder } from "@/lib/db";

// Reminder fields from the dashboard or the agent, checked in one place.

export type ReminderInput = {
  title?: unknown;
  dueAt?: unknown;
  /** Minutes from now; wins over dueAt. Lets "call me in 1 minute" work without date maths. */
  inMinutes?: unknown;
  callPhone?: unknown;
  callName?: unknown;
  repeat?: unknown;
};

type Fields = Pick<Reminder, "title" | "dueAt" | "callPhone" | "callName" | "repeat">;

/**
 * Turn input into reminder fields, or an error message. With `partial`, only the fields given are
 * returned (for edits); an empty string clears an optional field.
 */
export function reminderFields(input: ReminderInput, partial = false): { fields: Partial<Fields> } | { error: string } {
  const fields: Partial<Fields> = {};
  const has = (k: keyof ReminderInput) => input[k] !== undefined && input[k] !== null;

  if (!partial || has("title")) {
    const title = typeof input.title === "string" ? input.title.trim().slice(0, 200) : "";
    if (!title) return { error: "What should Vardaan remind about?" };
    fields.title = title;
  }

  const minutes = typeof input.inMinutes === "number" ? input.inMinutes : typeof input.inMinutes === "string" ? Number(input.inMinutes) : NaN;
  if (Number.isFinite(minutes) && minutes > 0) {
    fields.dueAt = new Date(Date.now() + Math.min(minutes, 60 * 24 * 365) * 60_000).toISOString();
  } else if (has("dueAt")) {
    const raw = typeof input.dueAt === "string" ? input.dueAt.trim() : "";
    if (raw && Number.isNaN(Date.parse(raw))) return { error: "That time isn't valid." };
    fields.dueAt = raw ? new Date(raw).toISOString() : undefined;
  }

  if (has("callPhone")) {
    const raw = typeof input.callPhone === "string" ? input.callPhone.trim() : "";
    if (raw) {
      const phone = normalisePhone(raw);
      if (!phone) return { error: "That phone number doesn't look right. Use a 10-digit Indian number or +country code." };
      fields.callPhone = phone;
    } else fields.callPhone = undefined;
  }
  if (has("callName")) {
    // The name is spoken in the greeting and stored in the call reason, so keep it plain.
    const name = typeof input.callName === "string" ? input.callName.replace(/[:\n]/g, " ").trim().slice(0, 60) : "";
    fields.callName = name || undefined;
  }
  if (has("repeat")) fields.repeat = input.repeat === "daily" || input.repeat === true ? "daily" : undefined;

  // A daily reminder with no time would never ring.
  if (!partial && fields.repeat === "daily" && !fields.dueAt) return { error: "A daily reminder needs a time. Pick one (e.g. after breakfast = 09:00) and try again." };
  if (fields.callPhone && !partial && !fields.callName) fields.callName = "there";
  return { fields };
}

/** The next time a daily reminder is due after `at`. */
export function nextDaily(dueAt: string, at: string) {
  let t = Date.parse(dueAt);
  const now = Date.parse(at);
  while (t <= now) t += 24 * 60 * 60_000;
  return new Date(t).toISOString();
}

/** Call reason for a reminder: who it's for travels with the reason, which sets the greeting. */
export function reminderReason(r: Pick<Reminder, "title" | "callPhone" | "callName">) {
  return r.callPhone ? `Reminder for ${r.callName || "there"}: ${r.title}` : `Reminder: ${r.title}`;
}

