import { change, find, insert, list, newId, now, type CodeJob, type GitHubLink, type Task } from "@/lib/db";
import { DEMO_USER_ID } from "@/lib/demo";

// GitHub for coding tasks, over plain REST (no SDK).
// The user links one repository from Integrations with a fine-grained token. On a call they can then
// say "fix the login bug while I'm out": Vardaan opens an issue addressed to @claude, which the
// Claude Code GitHub Action in their repo picks up and works on in a new branch (docs/GITHUB_SETUP.md).
// Vardaan watches for the result, opens the pull request if the agent only pushed a branch, and
// phones the user. Nothing is merged until the user says yes, on the dashboard or on a call.

const API = "https://api.github.com";
/** The coding agent's trigger phrase (claude-code-action's default). */
export const TRIGGER = process.env.GITHUB_AGENT_TRIGGER?.trim() || "@claude";
/** How often a running job is checked, at most. */
const CHECK_EVERY_MS = 25_000;
/** A branch counts as finished once nothing has been pushed to it for this long and no run is active. */
const SETTLE_MS = 90_000;
/** Give up on a job with no result after this long. */
const GIVE_UP_MS = 2 * 60 * 60_000;

export class GitHubError extends Error {
  constructor(message: string, readonly status = 0) {
    super(message);
  }
}

async function gh<T>(token: string, path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    ...init,
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${token}`,
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "Vardaan",
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...init?.headers,
    },
  });
  const data = (await res.json().catch(() => ({}))) as T & { message?: string };
  if (!res.ok) {
    const hint = res.status === 401 ? "GitHub didn't accept the token." : res.status === 404 ? "Repository not found, or the token can't see it." : data.message;
    throw new GitHubError(hint || `GitHub returned ${res.status}`, res.status);
  }
  return data;
}

const REPO_RE = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;

/** "https://github.com/owner/name(.git)" or "owner/name" -> "owner/name". */
export function parseRepo(input: string) {
  const s = input.trim().replace(/^https?:\/\/github\.com\//i, "").replace(/\.git$/i, "").replace(/\/+$/, "");
  return REPO_RE.test(s) ? s : null;
}

/** Check the token can push to the repo, then save the link. */
export async function linkGitHub(userId: string, token: string, repoInput: string) {
  if (userId === DEMO_USER_ID) throw new GitHubError("The demo can't connect GitHub. Create a free account first.");
  const repo = parseRepo(repoInput);
  if (!repo) throw new GitHubError("Enter the repository as owner/name, e.g. octocat/hello-world.");
  if (!token.trim()) throw new GitHubError("Paste a GitHub token.");
  const t = token.trim();
  const [me, info] = await Promise.all([
    gh<{ login: string }>(t, "/user"),
    gh<{ full_name: string; default_branch: string; permissions?: { push?: boolean } }>(t, `/repos/${repo}`),
  ]);
  if (info.permissions && !info.permissions.push) throw new GitHubError(`The token can read ${info.full_name} but can't write to it. Give it Contents, Issues and Pull requests write access.`);
  const link: GitHubLink = { login: me.login, token: t, repo: info.full_name, defaultBranch: info.default_branch, connectedAt: now() };
  await change("users", userId, (u) => void (u.github = link));
  return { login: link.login, repo: link.repo };
}

export async function unlinkGitHub(userId: string) {
  await change("users", userId, (u) => void delete u.github);
}

export async function githubLinkFor(userId: string) {
  return (await find("users", { id: userId }))?.github ?? null;
}

// ---------------------------------------------------------------------------------------------
// Starting a job

/** Open an issue for the coding agent and track it as a task. Returns the reply for the model. */
export async function startCodeTask(userId: string, title: string, instructions: string) {
  const link = await githubLinkFor(userId);
  if (!link) return "GitHub isn't connected. Ask the user to connect it on the Integrations page.";
  if (!instructions) return "Describe what to change in the code.";
  const issueTitle = (title || instructions).replace(/\s+/g, " ").slice(0, 90);
  const body = [
    `${TRIGGER} ${instructions}`,
    "",
    `When you're done, push your changes to a new branch and open a pull request against \`${link.defaultBranch}\` that says "Closes #<this issue>". Don't merge it.`,
    "",
    "_Requested by phone through Vardaan. The pull request waits for the owner's approval._",
  ].join("\n");
  const issue = await gh<{ number: number; html_url: string }>(link.token, `/repos/${link.repo}/issues`, {
    method: "POST",
    body: JSON.stringify({ title: issueTitle, body }),
  });
  const job: CodeJob = { repo: link.repo, issueNumber: issue.number, issueUrl: issue.html_url, state: "queued", startedAt: now() };
  const id = newId();
  await insert("tasks", {
    id,
    userId,
    request: instructions,
    status: "working",
    steps: [`Opened issue #${issue.number} in ${link.repo}`, "The coding agent works on a new branch", "Vardaan calls you when the pull request is ready"],
    answers: [],
    drafts: [],
    code: job,
    createdAt: now(),
    updatedAt: now(),
  });
  return `Handed to the coding agent as issue #${issue.number} in ${link.repo}. Tell the user they can hang up: you'll call them back when the pull request is ready, and nothing is merged without their yes.`;
}

// ---------------------------------------------------------------------------------------------
// Watching a job

type Pull = { number: number; html_url: string; title: string; body: string | null; head: { ref: string }; merged_at: string | null; state: string; created_at: string };
type PullDetail = Pull & { changed_files: number; additions: number; deletions: number; merged: boolean };

const mentionsIssue = (text: string | null, n: number) => new RegExp(`#${n}\\b`).test(text ?? "");

async function findPull(token: string, job: CodeJob) {
  const pulls = await gh<Pull[]>(token, `/repos/${job.repo}/pulls?state=all&sort=created&direction=desc&per_page=30`);
  return pulls.find(
    (p) => Date.parse(p.created_at) >= Date.parse(job.startedAt) - 60_000 && (p.head.ref.includes(`issue-${job.issueNumber}`) || mentionsIssue(p.body, job.issueNumber) || mentionsIssue(p.title, job.issueNumber)),
  );
}

async function findBranch(token: string, job: CodeJob) {
  // claude-code-action names its branches claude/issue-<number>-<timestamp>.
  const refs = await gh<{ ref: string }[]>(token, `/repos/${job.repo}/git/matching-refs/heads/claude/issue-${job.issueNumber}-`).catch(() => []);
  const ref = refs.at(-1)?.ref;
  return ref ? ref.replace(/^refs\/heads\//, "") : null;
}

/** Workflow runs started since the job began: how many are still going, and how many have finished. Null if the token can't read Actions. */
async function runs(token: string, job: CodeJob) {
  try {
    const since = new Date(Date.parse(job.startedAt) - 60_000).toISOString();
    const { workflow_runs } = await gh<{ workflow_runs: { status: string }[] }>(token, `/repos/${job.repo}/actions/runs?created=>=${since}&per_page=30`);
    return { active: workflow_runs.filter((r) => r.status !== "completed").length, done: workflow_runs.filter((r) => r.status === "completed").length };
  } catch {
    return null;
  }
}

async function lastPushAt(token: string, job: CodeJob, branch: string) {
  const commits = await gh<{ commit: { committer: { date: string } } }[]>(token, `/repos/${job.repo}/commits?sha=${encodeURIComponent(branch)}&per_page=1`);
  return Date.parse(commits[0]?.commit.committer.date ?? job.startedAt);
}

async function openPull(link: GitHubLink, job: CodeJob, branch: string, request: string) {
  try {
    return await gh<Pull>(link.token, `/repos/${job.repo}/pulls`, {
      method: "POST",
      body: JSON.stringify({
        title: request.replace(/\s+/g, " ").slice(0, 90),
        head: branch,
        base: link.defaultBranch,
        body: `Closes #${job.issueNumber}\n\nOpened by Vardaan from the coding agent's branch. Waiting for the owner's approval.`,
      }),
    });
  } catch (err) {
    // Another check, or the agent itself, opened it first.
    if (err instanceof GitHubError && err.status === 422) return (await findPull(link.token, job)) ?? null;
    throw err;
  }
}

/** The coding agent's latest comment on the issue, for when it answered without changing code. */
async function agentReply(token: string, job: CodeJob) {
  const comments = await gh<{ body: string; user: { type: string } }[]>(token, `/repos/${job.repo}/issues/${job.issueNumber}/comments?per_page=50`).catch(() => []);
  const last = [...comments].reverse().find((c) => c.user.type === "Bot");
  return last?.body.replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim().slice(0, 400) ?? "";
}

const waiting = (t: Task) => t.status === "working" && t.code?.state === "queued";

/** The pull request is ready: record it, ask for approval and phone the user (once). */
async function pullReady(task: Task, link: GitHubLink, pull: Pull) {
  const pr = await gh<PullDetail>(link.token, `/repos/${task.code!.repo}/pulls/${pull.number}`);
  const files = `${pr.changed_files} file${pr.changed_files === 1 ? "" : "s"} changed (+${pr.additions} −${pr.deletions})`;
  const claimed = await change("tasks", task.id, (t) => {
    if (!waiting(t) || !t.code) return false;
    Object.assign(t.code, { state: pr.merged ? "merged" : "pr_open", branch: pr.head.ref, prNumber: pr.number, prUrl: pr.html_url, prTitle: pr.title, changedFiles: pr.changed_files, additions: pr.additions, deletions: pr.deletions });
    t.status = pr.merged ? "done" : "needs_approval";
    t.steps = [...t.steps.slice(0, 2), `Pull request #${pr.number} is ready`];
    t.summary = pr.merged
      ? `Pull request #${pr.number} (${pr.title}) was already merged. ${files}.`
      : `Pull request #${pr.number} is ready: ${pr.title}. ${files}. Merge it here, or tell me on a call.`;
    t.updatedAt = now();
    return true;
  });
  if (!claimed || pr.merged) return;
  const { startCall, notifyUser } = await import("@/lib/phone");
  try {
    await startCall(task.userId, `Code ready: ${task.request.slice(0, 100)}`, task.id);
  } catch {
    await notifyUser(task.userId, `Vardaan: your code changes are ready in pull request #${pr.number}. ${files}. Open your dashboard to merge it.`).catch(() => {});
  }
}

async function endJob(task: Task, ok: boolean, summary: string) {
  const ended = await change("tasks", task.id, (t) => {
    if (!waiting(t) || !t.code) return false;
    t.code.state = ok ? "replied" : "failed";
    t.status = ok ? "done" : "failed";
    if (ok) t.summary = summary;
    else t.error = summary;
    t.updatedAt = now();
    return true;
  });
  if (!ended) return;
  const { notifyUser } = await import("@/lib/phone");
  await notifyUser(task.userId, `Vardaan: ${summary}`).catch(() => {});
}

async function checkOne(task: Task) {
  const job = task.code!;
  const t = Date.now();
  if (job.checkedAt && t - Date.parse(job.checkedAt) < CHECK_EVERY_MS) return;
  const stamped = await change("tasks", task.id, (x) => {
    if (!waiting(x) || !x.code) return false;
    if (x.code.checkedAt && t - Date.parse(x.code.checkedAt) < CHECK_EVERY_MS) return false;
    x.code.checkedAt = new Date(t).toISOString();
    return true;
  });
  if (!stamped) return;

  const link = await githubLinkFor(task.userId);
  if (!link || link.repo !== job.repo) return endJob(task, false, `GitHub was disconnected, so I stopped watching issue #${job.issueNumber}.`);

  const pull = await findPull(link.token, job);
  if (pull) return pullReady(task, link, pull);

  const age = t - Date.parse(job.startedAt);
  const branch = await findBranch(link.token, job);
  const r = await runs(link.token, job);
  if (branch) {
    if (r?.active) return;
    if (t - (await lastPushAt(link.token, job, branch)) < SETTLE_MS) return;
    const opened = await openPull(link, job, branch, task.request);
    if (opened) return pullReady(task, link, opened);
    return;
  }
  // No branch: the agent may have answered in a comment instead, or never started.
  if (r && !r.active && r.done > 0 && age > 3 * 60_000) {
    const reply = await agentReply(link.token, job);
    return endJob(task, Boolean(reply), reply ? `The coding agent replied on issue #${job.issueNumber} without changing code: ${reply}` : `The coding agent finished issue #${job.issueNumber} without pushing any changes.`);
  }
  if (age > GIVE_UP_MS) {
    return endJob(task, false, `No code came back for issue #${job.issueNumber} in two hours. Check that the Claude Code GitHub Action is installed in ${job.repo} (docs/GITHUB_SETUP.md).`);
  }
}

/** Check running coding jobs, for one user or everyone. Cheap: each job is checked at most every 25 s. */
export async function checkCodeTasks(userId?: string) {
  const tasks = (await list("tasks", userId ? { userId, status: "working" } : { status: "working" })).filter(waiting);
  for (const task of tasks) await checkOne(task).catch((err) => console.error("code task check failed", task.id, err));
}

// ---------------------------------------------------------------------------------------------
// Approving

/** Coding jobs whose pull request waits for the user's approval. */
export async function openPulls(userId: string) {
  return (await list("tasks", { userId, status: "needs_approval" })).filter((t) => t.code?.state === "pr_open");
}

/** Merge the pull request of a coding task the user approved. */
export async function mergeCodeTask(userId: string, taskId: string) {
  const task = await find("tasks", { id: taskId, userId });
  const job = task?.code;
  if (!task || !job?.prNumber) throw new GitHubError("No pull request found for this task.");
  if (job.state === "merged") return { already: true, prNumber: job.prNumber };
  if (job.state !== "pr_open") throw new GitHubError("This pull request isn't waiting for approval.");
  const link = await githubLinkFor(userId);
  if (!link || link.repo !== job.repo) throw new GitHubError(`Reconnect GitHub for ${job.repo} first.`);
  const res = await gh<{ merged: boolean; message?: string }>(link.token, `/repos/${job.repo}/pulls/${job.prNumber}/merge`, {
    method: "PUT",
    body: JSON.stringify({ merge_method: "squash", commit_title: `${job.prTitle ?? task.request.slice(0, 80)} (#${job.prNumber})` }),
  });
  if (!res.merged) throw new GitHubError(res.message || "GitHub didn't merge it.");
  await change("tasks", task.id, (t) => {
    if (!t.code) return;
    t.code.state = "merged";
    t.status = "done";
    t.summary = `Merged pull request #${job.prNumber} into ${link.defaultBranch}.`;
    t.steps = [...t.steps, `Merged into ${link.defaultBranch}`];
    t.updatedAt = now();
  });
  return { already: false, prNumber: job.prNumber };
}
