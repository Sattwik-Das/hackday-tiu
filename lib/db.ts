import { database, usesD1 } from "@/lib/storage";
import { promises as fs } from "fs";
import path from "path";
import { randomUUID } from "crypto";
import { DEMO_EMAIL, DEMO_USER_ID, demoData } from "@/lib/demo";

export type User = {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  /** Mobile number in E.164 format (+919876543210). Vardaan calls and texts this number. */
  phone?: string;
  /** Language for phone calls, e.g. "en-IN" or "hi-IN". */
  lang?: string;
  /** Emergency contact. Vardaan emails them at once, without asking, when the user says so. */
  emergencyName?: string;
  emergencyEmail?: string;
  /** Google account linked for Calendar and Gmail. Server-side only: never send to the browser. */
  google?: GoogleLink;
  /** GitHub repository linked for coding tasks. Server-side only: never send to the browser. */
  github?: GitHubLink;
  /** AI tokens Vardaan spent for this user. `today` counts the day `day` (YYYY-MM-DD, app time zone). */
  usage?: TokenUsage;
  createdAt: string;
};

export type TokenUsage = { total: number; today: number; day: string };

export type GitHubLink = {
  /** GitHub login of the token's owner. */
  login: string;
  /** Personal access token (fine-grained) with contents, issues and pull requests access. */
  token: string;
  /** "owner/name" */
  repo: string;
  defaultBranch: string;
  connectedAt: string;
};

/** A coding job handed to the coding agent in the user's repo (see lib/github.ts). */
export type CodeJob = {
  repo: string;
  issueNumber: number;
  issueUrl: string;
  /** queued: the agent is working. pr_open: a pull request waits for approval. replied: answered without code. */
  state: "queued" | "pr_open" | "merged" | "replied" | "failed";
  branch?: string;
  prNumber?: number;
  prUrl?: string;
  prTitle?: string;
  changedFiles?: number;
  additions?: number;
  deletions?: number;
  startedAt: string;
  checkedAt?: string;
};

export type GoogleLink = {
  email: string;
  accessToken: string;
  refreshToken: string;
  /** When accessToken expires (ms since epoch). */
  expiresAt: number;
  scopes: string[];
  connectedAt: string;
};

export type TaskStatus = "planning" | "working" | "needs_input" | "needs_approval" | "done" | "failed";

export type Draft = {
  id: string;
  channel: "email" | "sms" | "whatsapp";
  to: string;
  subject?: string;
  body: string;
  /** sent: emailed by Vardaan over SMTP. approved: handed to the user's own app to send. */
  status: "draft" | "sent" | "approved" | "failed";
  error?: string;
};

export type Task = {
  id: string;
  userId: string;
  request: string;
  status: TaskStatus;
  steps: string[];
  question?: string;
  answers: { question: string; answer: string }[];
  drafts: Draft[];
  summary?: string;
  error?: string;
  /** Set when the task is a coding job in the user's GitHub repo. */
  code?: CodeJob;
  /** AI tokens spent on this task. */
  tokens?: number;
  createdAt: string;
  updatedAt: string;
};

export type Memory = { id: string; userId: string; fact: string; createdAt: string };
export type Reminder = {
  id: string;
  userId: string;
  title: string;
  dueAt?: string;
  /** When Vardaan phoned about this reminder (one-off reminders only; it is then done). */
  calledAt?: string;
  /** Phone someone else instead of the user, e.g. a parent who needs to take medicine. */
  callPhone?: string;
  callName?: string;
  /** "daily": after each call the reminder moves to the same time the next day. */
  repeat?: "daily";
  /** Last call for a repeating reminder. */
  lastCalledAt?: string;
  createdAt: string;
};

export type CallTurn = { role: "user" | "assistant"; content: string; at: string };

/** A phone call between Vardaan and a user, kept as a log with its transcript. */
export type CallLog = {
  id: string;
  userId: string;
  direction: "outbound" | "inbound";
  /** Why Vardaan called: "Call me" from the dashboard, or a reminder. */
  reason: string;
  phone: string;
  status: "queued" | "ringing" | "in-progress" | "completed" | "busy" | "no-answer" | "failed" | "canceled";
  /** Sarvam Voice Agents ids: the outbound attempt, and the conversation (set once it connects). */
  sarvamAttemptId?: string;
  sarvamInteractionId?: string;
  turns: CallTurn[];
  silences: number;
  taskIds: string[];
  error?: string;
  startedAt: string;
  answeredAt?: string;
  endedAt?: string;
  durationSec?: number;
  /** AI tokens spent answering on this call. */
  tokens?: number;
};

/** A text message sent to or received from the user. */
export type MessageLog = {
  id: string;
  userId: string;
  direction: "outbound" | "inbound";
  body: string;
  status: "sent" | "failed" | "received";
  error?: string;
  createdAt: string;
};

type Data = {
  users: User[];
  tasks: Task[];
  memories: Memory[];
  reminders: Reminder[];
  calls: CallLog[];
  messages: MessageLog[];
};

const FILE = path.join(process.cwd(), "data", "db.json");
const EMPTY: Data = { users: [], tasks: [], memories: [], reminders: [], calls: [], messages: [] };

async function loadFile(): Promise<Data> {
  try {
    return { ...EMPTY, ...JSON.parse(await fs.readFile(FILE, "utf8")) };
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return structuredClone(EMPTY);
    throw err;
  }
}

/** The stored data plus the read-only demo account, which lives only in memory. */
async function load(): Promise<Data> {
  const data = await loadFile();
  const demo = demoData();
  return {
    users: [...data.users, demo.user],
    tasks: [...data.tasks, ...demo.tasks],
    memories: [...data.memories, ...demo.memories],
    reminders: [...data.reminders, ...demo.reminders],
    calls: [...data.calls, ...demo.calls],
    messages: [...data.messages, ...demo.messages],
  };
}

/** Drop the demo account before saving, so it's never written to disk. */
function withoutDemo(data: Data): Data {
  const keep = <T extends { userId: string }>(rows: T[]) => rows.filter((r) => r.userId !== DEMO_USER_ID);
  return {
    users: data.users.filter((u) => u.id !== DEMO_USER_ID),
    tasks: keep(data.tasks),
    memories: keep(data.memories),
    reminders: keep(data.reminders),
    calls: keep(data.calls),
    messages: keep(data.messages),
  };
}

let queue: Promise<unknown> = Promise.resolve();

/** Read the store. */
async function read<T>(fn: (data: Data) => T): Promise<T> {
  await queue;
  return fn(await load());
}

/** Read-modify-write the store atomically with respect to other writes. */
function write<T>(fn: (data: Data) => T): Promise<T> {
  const run = queue.then(async () => {
    const data = await load();
    const result = fn(data);
    await fs.mkdir(path.dirname(FILE), { recursive: true });
    const tmp = `${FILE}.${process.pid}.tmp`;
    await fs.writeFile(tmp, JSON.stringify(withoutDemo(data), null, 2));
    await fs.rename(tmp, FILE);
    return result;
  });
  queue = run.catch(() => {});
  return run;
}

export const newId = () => randomUUID();
export const now = () => new Date().toISOString();

type Table = keyof Data;
type RecordOf<K extends Table> = Data[K][number];
type Filter<K extends Table> = Partial<RecordOf<K>>;

const jsonFields = new Set(["google", "github", "code", "usage", "steps", "answers", "drafts", "turns", "taskIds"]);
// Columns whose names don't follow camelCase -> snake_case.
const RENAMED: Record<string, string> = { google: "google_data", github: "github_data", code: "code_job", usage: "usage_data" };
const FIELD_OF = Object.fromEntries(Object.entries(RENAMED).map(([k, v]) => [v, k]));
const column = (key: string) => RENAMED[key] ?? key.replace(/[A-Z]/g, c => "_" + c.toLowerCase());
type Value = string | number | null;
type Row = Record<string, Value>;

function encode(record: object): Row {
  const row: Row = {};
  for (const [key, value] of Object.entries(record)) {
    row[column(key)] = value == null ? null : jsonFields.has(key) ? JSON.stringify(value) : value;
  }
  return row;
}

function decode<K extends Table>(row: Row): RecordOf<K> {
  const obj: Record<string, unknown> = {};
  for (const [name, value] of Object.entries(row)) {
    if (value === null) continue;
    const key = FIELD_OF[name] ?? name.replace(/_([a-z])/g, (_, c) => c.toUpperCase());
    obj[key] = jsonFields.has(key) ? JSON.parse(String(value)) : value;
  }
  return obj as RecordOf<K>;
}

// Filters are built by server code. All request values are bound parameters.
function where(row: Row) {
  const keys = Object.keys(row);
  if (!keys.length) throw new Error("Expected a scoped query");
  return keys.map(key => key + " IS ?").join(" AND ");
}

function matches(record: object, filter: object) {
  return Object.entries(filter).every(([key, value]) => Reflect.get(record, key) === value);
}

function demoRows<K extends Table>(table: K, filter: Filter<K>): RecordOf<K>[] {
  const demo = demoData();
  const rows = table === "users" ? [demo.user] : demo[table as Exclude<Table, "users">];
  return rows.filter(item => matches(item, filter)) as RecordOf<K>[];
}

export async function list<K extends Table>(table: K, filter: Filter<K>): Promise<RecordOf<K>[]> {
  if (!usesD1()) return read(d => (d[table] as RecordOf<K>[]).filter(item => matches(item, filter)));
  const params = encode(filter);
  const { results } = await database().prepare(
    `SELECT * FROM ${table} WHERE ${where(params)} ORDER BY rowid`
  ).bind(...Object.values(params)).all<Row>();
  const rows = results.map(row => decode<K>(row));
  if ((!rows.length && table === "users") || ("userId" in filter && filter.userId === DEMO_USER_ID)) {
    rows.push(...demoRows(table, filter));
  }
  return rows;
}

export async function find<K extends Table>(table: K, filter: Filter<K>) {
  return (await list(table, filter))[0] as RecordOf<K> | undefined;
}

export async function insert<K extends Table>(table: K, record: RecordOf<K>): Promise<boolean> {
  if (record.id === DEMO_USER_ID || ("userId" in record && record.userId === DEMO_USER_ID)) return false;
  if (!usesD1()) return write(d => {
    if ("email" in record && d.users.some(u => u.email === record.email)) return false;
    (d[table] as RecordOf<K>[]).push(record);
    return true;
  });
  if ("email" in record && record.email === DEMO_EMAIL) return false;
  const row = encode(record);
  const keys = Object.keys(row);
  const conflict = table === "users" || table === "calls" ? " ON CONFLICT DO NOTHING" : "";
  const result = await database().prepare(
    `INSERT INTO ${table} (${keys.join(",")}) VALUES (${keys.map(() => "?").join(",")})${conflict}`
  ).bind(...Object.values(row)).run();
  return result.meta.changes === 1;
}

// A Worker can race another Worker when appending a turn or approving a draft.
// Compare the original row before updating. Re-read and replay only synchronous,
// side-effect-free mutations if another request won the race.
export async function change<K extends Table, T>(
  table: K, id: string, mutate: (item: RecordOf<K>) => T, owner?: string,
): Promise<T | undefined> {
  if (id === DEMO_USER_ID || owner === DEMO_USER_ID) return;
  const filter = owner === undefined ? { id } : { id, userId: owner };
  if (!usesD1()) return write(d => {
    const item = (d[table] as RecordOf<K>[]).find(row => matches(row, filter));
    if (item) return mutate(item);
  });
  const db = database();
  const params = encode(filter);
  for (let attempt = 0; attempt < 5; attempt++) {
    const original = await db.prepare(`SELECT * FROM ${table} WHERE ${where(params)}`)
      .bind(...Object.values(params)).first<Row>();
    if (!original) return;
    const item = decode<K>(original);
    const result = mutate(item);
    const next = encode(item);
    const keys = Object.keys(original).filter(k => k !== "id" && (next[k] ?? null) !== original[k]);
    if (!keys.length) return result;
    const updated = await db.prepare(
      `UPDATE ${table} SET ${keys.map(k => k + " = ?").join(",")} WHERE ${where(original)}`
    ).bind(...keys.map(k => next[k] ?? null), ...Object.values(original)).run();
    if (updated.meta.changes === 1) return result;
  }
  throw new Error("Concurrent updates prevented saving " + table);
}

export async function remove(table: "memories" | "reminders", id: string, userId: string) {
  if (!usesD1()) return write(d => {
    const rows = d[table];
    const index = rows.findIndex(row => row.id === id && row.userId === userId);
    if (index >= 0) rows.splice(index, 1);
  });
  await database().prepare(`DELETE FROM ${table} WHERE id = ? AND user_id = ?`).bind(id, userId).run();
}

// Status polling needs only the state of active tasks and calls.
export async function activeStatuses(userId: string) {
  if (!usesD1() || userId === DEMO_USER_ID) {
    const [tasks, calls] = await Promise.all([list("tasks", { userId }), list("calls", { userId })]);
    return {
      activeTasks: tasks.filter(t => ["planning", "working"].includes(t.status)),
      activeCalls: calls.filter(c => ["queued", "ringing", "in-progress"].includes(c.status)),
    };
  }
  const db = database();
  const [tasks, calls] = await db.batch<{ status: string }>([
    db.prepare("SELECT status FROM tasks WHERE user_id = ? AND status IN ('planning','working')").bind(userId),
    db.prepare("SELECT status FROM calls WHERE user_id = ? AND status IN ('queued','ringing','in-progress') ORDER BY rowid").bind(userId),
  ]);
  return { activeTasks: tasks.results, activeCalls: calls.results };
}

export async function activeCalls(userId?: string) {
  if (!usesD1()) return read(d => d.calls.filter(c => (!userId || c.userId === userId)
    && ["queued", "ringing", "in-progress"].includes(c.status)));
  const query = database().prepare(
    "SELECT * FROM calls WHERE status IN ('queued','ringing','in-progress')" +
    (userId ? " AND user_id = ?" : "") + " ORDER BY rowid"
  );
  const { results } = await (userId ? query.bind(userId) : query).all<Row>();
  return results.map(row => decode<"calls">(row));
}

export async function dueReminders(at: string) {
  if (!usesD1()) return read(d => d.reminders.filter(r => r.dueAt && !r.calledAt && Date.parse(r.dueAt) <= Date.parse(at)));
  const { results } = await database().prepare(
    "SELECT * FROM reminders WHERE called_at IS NULL AND due_at <= ? ORDER BY due_at"
  ).bind(at).all<Row>();
  return results.map(row => decode<"reminders">(row));
}
