import type { CallLog } from "@/lib/db";

/** What Vardaan says first on a call, based on why it's calling. Used for the Sarvam call greeting and transcript. */
export function openingLine(call: Pick<CallLog, "reason" | "direction">, name?: string) {
  const first = name?.split(" ")[0] || "there";
  if (call.direction === "inbound") return `Hi ${first}, this is Vardaan, your AI assistant. What can I help you with?`;
  const forContact = parseContactReason(call.reason);
  if (forContact) {
    // Calling someone else for the user: introduce whose assistant this is, then the reminder.
    const them = forContact.name === "there" ? "" : ` ${forContact.name}`;
    return `Hello${them}, this is Vardaan, ${first}'s assistant. ${first} asked me to remind you: ${forContact.title}. Have you done it yet?`;
  }
  if (call.reason.startsWith("Reminder:")) {
    return `Hi ${first}, this is Vardaan, your AI assistant. I'm calling about your reminder: ${call.reason.slice(9).trim()}. Would you like me to do anything about it?`;
  }
  if (call.reason.startsWith("Task result:")) {
    return `Hi ${first}, this is Vardaan, your AI assistant. I'm calling because you asked me to help with: ${call.reason.slice(12).trim()}. Is this a good time to go over the results?`;
  }
  if (call.reason.startsWith("Code ready:")) {
    return `Hi ${first}, this is Vardaan, your AI assistant. The code changes you asked for are done: ${call.reason.slice(11).trim()}. The pull request is ready. Should I merge it, or would you like to review it first?`;
  }
  if (call.reason === "Call me") return `Hi ${first}, this is Vardaan, your AI assistant. What can I help you with today?`;
  return `Hi ${first}, this is Vardaan, your AI assistant. I'm calling about: ${call.reason}. Is this a good time?`;
}

/** "Reminder for Maa: take the 8 pm tablet" → { name: "Maa", title: "take the 8 pm tablet" }. */
export function parseContactReason(reason: string) {
  const m = /^Reminder for ([^:]+): ([\s\S]*)$/.exec(reason);
  return m ? { name: m[1].trim(), title: m[2].trim() } : null;
}
